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

    public function fetchColumn(int $column = 0): mixed
    {
        if (!$this->rows) {
            return false;
        }
        $row = reset($this->rows);
        return is_array($row) ? (array_values($row)[$column] ?? false) : $row;
    }

    public function rowCount(): int
    {
        return $this->affected;
    }
}

final class ClassificationTestPdo extends PDO
{
    private bool $transaction = false;

    public function __construct() {}

    public function beginTransaction(): bool
    {
        $this->transaction = true;
        return true;
    }

    public function commit(): bool
    {
        $this->transaction = false;
        return true;
    }

    public function rollBack(): bool
    {
        $this->transaction = false;
        return true;
    }

    public function inTransaction(): bool
    {
        return $this->transaction;
    }

    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        return new ClassificationTestStatement(static function (array $params) use ($query): array {
            global $classificationRows, $classificationRules, $classificationRuleNext;
            if (str_starts_with($query, 'INSERT INTO clasificacion_reglas')) {
                foreach ($classificationRules as &$rule) {
                    if ($rule['firma'] === $params[0]) {
                        $rule['estado'] = $params[4];
                        $rule['severidad'] = $params[5];
                        $rule['codigo_resultado'] = $params[6];
                        $rule['descripcion_resultado'] = $params[7];
                        $rule['actualizada_por'] = $params[9];
                        unset($rule);
                        return [1, []];
                    }
                }
                unset($rule);
                $classificationRules[] = [
                    'id' => $classificationRuleNext++,
                    'firma' => $params[0],
                    'software' => $params[1],
                    'codigo_entrada' => $params[2],
                    'descripcion_entrada' => $params[3],
                    'estado' => $params[4],
                    'severidad' => $params[5],
                    'codigo_resultado' => $params[6],
                    'descripcion_resultado' => $params[7],
                    'creada_por' => $params[8],
                    'actualizada_por' => $params[9],
                ];
                return [1, []];
            }

            if (str_starts_with($query, 'SELECT id FROM clasificacion_reglas')) {
                foreach ($classificationRules as $rule) {
                    if ($rule['firma'] === $params[0]) {
                        return [0, [['id' => $rule['id']]]];
                    }
                }
                return [0, []];
            }

            if (str_starts_with($query, 'DELETE FROM clasificacion_reglas')) {
                foreach ($classificationRules as $index => $rule) {
                    if ($rule['id'] === $params[0]) {
                        array_splice($classificationRules, $index, 1);
                        return [1, []];
                    }
                }
                return [0, []];
            }

            if (str_starts_with($query, 'SELECT id FROM copias')) {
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
                foreach (['software', 'codigo', 'desc_error'] as $field) {
                    if (!str_contains($query, "BINARY COALESCE({$field}, '') = BINARY ?")) {
                        throw new RuntimeException("La actualización debe filtrar por {$field}.");
                    }
                }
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
$classificationRules = [];
$classificationRuleNext = 1;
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
    if ($updated !== [1, 2] || ($response->payload['regla_global']['id'] ?? null) !== 1) {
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
    || $classificationRows[5]['estado'] !== 'ERROR'
    || $classificationRows[0]['clasificacion_fuente'] !== 'regla_global:1'
    || count($classificationRules) !== 1
    || $classificationRules[0]['codigo_entrada'] !== 'E42'
    || $classificationRules[0]['descripcion_entrada'] !== 'No se pudo conectar al repositorio'
    || $classificationRules[0]['codigo_resultado'] !== 'REPO_UNREACHABLE') {
    throw new RuntimeException('La clasificación general alteró copias fuera de su firma de error.');
}

try {
    CopyReviewController::handle('clasificacion_regla_eliminar', ['id' => 1], ['usuario' => 'tecnico']);
    throw new RuntimeException('La eliminación de regla no devolvió confirmación.');
} catch (ClassificationTestResponse $response) {
    if (($response->payload['eliminada'] ?? false) !== true || $classificationRules) {
        throw new RuntimeException('La regla global no se pudo desactivar.');
    }
}

echo "Regla global guardada, aplicada a pendientes y desactivable.\n";
