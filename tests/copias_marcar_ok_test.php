<?php
declare(strict_types=1);

final class CopyReviewTestFailure extends RuntimeException
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

final class CopyReviewTestResponse extends RuntimeException
{
    public function __construct(public array $payload)
    {
        parent::__construct('Controller response');
    }
}

final class CopyReviewTestStatement extends PDOStatement
{
    private $run;
    private int $affected = 0;

    public function __construct(callable $run)
    {
        $this->run = $run;
    }

    public function execute(?array $params = null): bool
    {
        $this->affected = ($this->run)($params ?? []);
        return true;
    }

    public function rowCount(): int
    {
        return $this->affected;
    }
}

final class CopyReviewTestPdo extends PDO
{
    public function __construct() {}

    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        return new CopyReviewTestStatement(static function (array $params) use ($query): int {
            global $copyReviewRow;
            if (strpos($query, "UPDATE copias SET estado='OK'") !== 0
                || strpos($query, "AND estado='ERROR'") === false
                || strpos($query, "codigo <> 'SIN_COPIA'") === false) {
                throw new RuntimeException('La consulta de marcado OK no conserva sus condiciones de seguridad.');
            }
            if ($copyReviewRow['id'] !== $params[2] || $copyReviewRow['estado'] !== 'ERROR'
                || ($copyReviewRow['codigo'] ?? null) === 'SIN_COPIA') {
                return 0;
            }
            $copyReviewRow['estado'] = 'OK';
            $copyReviewRow['severidad'] = 'normal';
            $copyReviewRow['codigo'] = null;
            $copyReviewRow['desc_error'] = '';
            $copyReviewRow['clasificacion_fuente'] = $params[0];
            $copyReviewRow['revisado'] = 1;
            $copyReviewRow['revisado_por'] = $params[1];
            $copyReviewRow['resultado_original'] = 'FALLO_GRAVE';
            return 1;
        });
    }
}

function db(): PDO
{
    global $copyReviewPdo;
    return $copyReviewPdo;
}

function copia_obtener(int $id): ?array
{
    global $copyReviewRow;
    return $copyReviewRow['id'] === $id ? $copyReviewRow : null;
}

function txt($value, int $limit): string
{
    return substr(trim((string) $value), 0, $limit);
}

function fail(string $message, int $status = 400): void
{
    throw new CopyReviewTestFailure($message, $status);
}

function out(array $payload): void
{
    throw new CopyReviewTestResponse($payload);
}

require __DIR__ . '/../src/Http/Controllers/CopyReviewController.php';

$copyReviewPdo = new CopyReviewTestPdo();
$copyReviewRow = [
    'id' => 42,
    'estado' => 'ERROR',
    'codigo' => 'JOB_FAILED',
    'severidad' => 'grave',
    'desc_error' => 'El correo contiene un marcador de éxito.',
    'resultado_original' => 'FALLO_GRAVE',
    'clasificacion_evidencia' => 'Job completed successfully.',
];

try {
    CopyReviewController::handle('marcar_ok', ['id' => 42], ['usuario' => 'tecnico']);
    throw new RuntimeException('No se devolvió la copia actualizada.');
} catch (CopyReviewTestResponse $response) {
    $copy = $response->payload['copia'] ?? [];
    if (($copy['estado'] ?? null) !== 'OK'
        || ($copy['clasificacion_fuente'] ?? null) !== 'manual:tecnico'
        || ($copy['resultado_original'] ?? null) !== 'FALLO_GRAVE'
        || ($copy['clasificacion_evidencia'] ?? null) !== 'Job completed successfully.') {
        throw new RuntimeException('El marcado OK no conserva el origen y la evidencia originales.');
    }
}

$copyReviewRow['estado'] = 'ERROR';
$copyReviewRow['codigo'] = 'SIN_COPIA';
try {
    CopyReviewController::handle('marcar_ok', ['id' => 42], ['usuario' => 'tecnico']);
    throw new RuntimeException('Se permitió marcar como OK una ausencia de copia.');
} catch (CopyReviewTestFailure $failure) {
    if ($failure->getMessage() !== 'Solo se pueden marcar como OK copias clasificadas como error.') {
        throw $failure;
    }
}

echo "Marcado manual OK y protección de SIN_COPIA correctos.\n";
