<?php
declare(strict_types=1);

final class ClassificationTestFailure extends RuntimeException
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

final class ClassificationTestResponse extends RuntimeException
{
    public function __construct(public array $payload)
    {
        parent::__construct('Controller response');
    }
}

final class ClassificationTestStatement extends PDOStatement
{
    private $run;
    private array $rows = [];
    private int $affected = 0;

    public function __construct(callable $run)
    {
        $this->run = $run;
    }

    public function execute(?array $params = null): bool
    {
        [$this->affected, $this->rows] = ($this->run)($params ?? []);
        return true;
    }

    public function fetchAll(int $mode = PDO::FETCH_DEFAULT, mixed ...$args): array
    {
        return $this->rows;
    }

    public function rowCount(): int
    {
        return $this->affected;
    }
}

final class ClassificationTestPdo extends PDO
{
    public function __construct() {}

    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        return new ClassificationTestStatement(static function (array $params) use ($query): array {
            global $classificationRows;
            foreach (['software', 'codigo', 'desc_error'] as $field) {
                if (!str_contains($query, "BINARY COALESCE({$field}, '') = BINARY ?")) {
                    throw new RuntimeException("La clasificación debe filtrar por {$field}.");
                }
            }
            foreach (['tarea', 'maquina_virtual', 'resultado_original', 'clasificacion_evidencia'] as $field) {
                if (str_contains($query, "BINARY COALESCE({$field}, '') = BINARY ?")) {
                    throw new RuntimeException("La clasificación no debe separar por {$field}.");
                }
            }

            if (str_starts_with($query, 'SELECT id FROM copias')) {
                $matching = [];
                foreach ($classificationRows as $row) {
                    if ($row['estado'] === 'REVISION'
                        && $row['software'] === $params[0]
                        && $row['codigo'] === $params[1]
                        && $row['desc_error'] === $params[2]) {
                        $matching[] = $row['id'];
                    }
                }
                return [0, $matching];
            }

            if (str_starts_with($query, 'UPDATE copias SET estado=?')) {
                $filter = array_slice($params, 5);
                $updated = 0;
                foreach ($classificationRows as &$row) {
                    if ($row['estado'] === 'REVISION'
                        && $row['software'] === $filter[0]
                        && $row['codigo'] === $filter[1]
                        && $row['desc_error'] === $filter[2]) {
                        $row['estado'] = $params[0];
                        $row['severidad'] = $params[1];
                        $row['codigo'] = $params[2];
                        $row['desc_error'] = $params[3];
                        $row['clasificacion_fuente'] = $params[4];
                        $updated++;
                    }
                }
                unset($row);
                return [$updated, []];
            }

            throw new RuntimeException('Consulta de clasificación inesperada.');
        });
    }
}

function db(): PDO
{
    global $classificationPdo;
    return $classificationPdo;
}

function txt($value, int $limit): string
{
    return substr(trim((string) $value), 0, $limit);
}

function fail(string $message, int $status = 400): void
{
    throw new ClassificationTestFailure($message, $status);
}

function out(array $payload): void
{
    throw new ClassificationTestResponse($payload);
}

require __DIR__ . '/../src/Http/Controllers/CopyReviewController.php';

$classificationPdo = new ClassificationTestPdo();
$classificationRows = [
    [
        'id' => 1, 'estado' => 'REVISION', 'software' => 'Veeam', 'codigo' => 'E42',
        'desc_error' => 'No se pudo conectar al repositorio', 'tarea' => 'Copia A',
        'maquina_virtual' => 'VM-01', 'resultado_original' => 'FALLO',
        'clasificacion_evidencia' => 'detalle tarea A',
    ],
    [
        'id' => 2, 'estado' => 'REVISION', 'software' => 'Veeam', 'codigo' => 'E42',
        'desc_error' => 'No se pudo conectar al repositorio', 'tarea' => 'Copia B',
        'maquina_virtual' => 'VM-02', 'resultado_original' => 'WARNING',
        'clasificacion_evidencia' => 'detalle tarea B',
    ],
    [
        'id' => 3, 'estado' => 'REVISION', 'software' => 'Veeam', 'codigo' => 'E42',
        'desc_error' => 'Error de autenticación', 'tarea' => 'Copia A',
        'maquina_virtual' => 'VM-01', 'resultado_original' => 'FALLO',
        'clasificacion_evidencia' => 'auth failure',
    ],
    [
        'id' => 4, 'estado' => 'REVISION', 'software' => 'Iperius', 'codigo' => 'E42',
        'desc_error' => 'No se pudo conectar al repositorio', 'tarea' => 'Copia C',
        'maquina_virtual' => 'VM-03', 'resultado_original' => 'FALLO',
        'clasificacion_evidencia' => 'detalle iperius',
    ],
    [
        'id' => 5, 'estado' => 'REVISION', 'software' => 'Veeam', 'codigo' => 'E99',
        'desc_error' => 'No se pudo conectar al repositorio', 'tarea' => 'Copia D',
        'maquina_virtual' => 'VM-04', 'resultado_original' => 'FALLO',
        'clasificacion_evidencia' => 'otro código',
    ],
    [
        'id' => 6, 'estado' => 'ERROR', 'software' => 'Veeam', 'codigo' => 'E42',
        'desc_error' => 'No se pudo conectar al repositorio', 'tarea' => 'Copia E',
        'maquina_virtual' => 'VM-05', 'resultado_original' => 'FALLO',
        'clasificacion_evidencia' => 'ya clasificado',
    ],
];

try {
    CopyReviewController::handle('clasificar_revision', [
        'grupo' => [
            'software' => 'Veeam',
            'codigo' => 'E42',
            'desc_error' => 'No se pudo conectar al repositorio',
        ],
        'estado' => 'ERROR',
        'severidad' => 'grave',
        'codigo' => 'REPO_UNREACHABLE',
        'desc_error' => 'El repositorio no está accesible',
    ], ['usuario' => 'tecnico']);
    throw new RuntimeException('La clasificación no devolvió las copias actualizadas.');
} catch (ClassificationTestResponse $response) {
    $updated = $response->payload['actualizadas'] ?? [];
    if ($updated !== [1, 2]) {
        throw new RuntimeException('Se deben actualizar solo los pendientes con igual software, código y descripción.');
    }
}

if ($classificationRows[0]['estado'] !== 'ERROR'
    || $classificationRows[1]['estado'] !== 'ERROR'
    || $classificationRows[0]['codigo'] !== 'REPO_UNREACHABLE'
    || $classificationRows[1]['codigo'] !== 'REPO_UNREACHABLE'
    || $classificationRows[2]['estado'] !== 'REVISION'
    || $classificationRows[3]['estado'] !== 'REVISION'
    || $classificationRows[4]['estado'] !== 'REVISION'
    || $classificationRows[5]['estado'] !== 'ERROR') {
    throw new RuntimeException('La clasificación general alteró copias fuera de su firma de error.');
}

echo "Clasificación agrupada por software, código y descripción correcta.\n";
