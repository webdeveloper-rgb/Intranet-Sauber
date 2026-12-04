<?php
declare(strict_types=1);

require __DIR__ . '/../src/Backup/CopyRepository.php';

final class CopyCacheStatement extends PDOStatement
{
    private $run;
    private $result;

    public function __construct(callable $run)
    {
        $this->run = $run;
    }

    public function execute(?array $params = null): bool
    {
        $this->result = ($this->run)($params ?? []);
        return true;
    }

    public function fetchColumn(int $column = 0): mixed
    {
        return $this->result;
    }
}

final class CopyCachePdo extends PDO
{
    public array $queries = [];
    public array $deletedKeys = [];

    public function __construct() {}

    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        $this->queries[] = $query;
        return new CopyCacheStatement(function (array $params) use ($query) {
            if (str_starts_with($query, 'SELECT payload FROM panel_cache')) {
                return json_encode([['id' => 'sin-copia-1', 'estado' => 'ERROR']]);
            }
            if (str_starts_with($query, 'DELETE FROM panel_cache')) {
                $this->deletedKeys[] = $params[0];
                return true;
            }
            throw new RuntimeException('Consulta de caché inesperada: ' . $query);
        });
    }
}

$pdo = new CopyCachePdo();
$cached = copias_sin_recibir_cache($pdo);
$expected = [['id' => 'sin-copia-1', 'estado' => 'ERROR']];
if ($cached !== $expected || count($pdo->queries) !== 1) {
    throw new RuntimeException('Un acierto de caché debe devolver datos sin recalcular el listado.');
}

copias_sin_recibir_cache_invalidar($pdo);
$expectedKey = hash('sha256', 'copias_sin_recibir:v6');
if ($pdo->deletedKeys !== [$expectedKey]) {
    throw new RuntimeException('La invalidación debe borrar la entrada de caché correcta.');
}

echo "Acierto de caché e invalidación correctos.\n";
