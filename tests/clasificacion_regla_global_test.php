<?php
declare(strict_types=1);

require __DIR__ . '/../src/Backup/ClassificationRules.php';

final class GlobalRuleTestStatement extends PDOStatement
{
    private $run;
    private ?array $row = null;

    public function __construct(callable $run)
    {
        $this->run = $run;
    }

    public function execute(?array $params = null): bool
    {
        $this->row = ($this->run)($params ?? []);
        return true;
    }

    public function fetch(int $mode = PDO::FETCH_DEFAULT, int $cursorOrientation = PDO::FETCH_ORI_NEXT, int $cursorOffset = 0): mixed
    {
        return $this->row ?? false;
    }
}

final class GlobalRuleTestPdo extends PDO
{
    public int $lookups = 0;
    public array $rule;

    public function __construct(array $rule)
    {
        $this->rule = $rule;
    }

    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        if (!str_contains($query, 'FROM clasificacion_reglas WHERE firma=?')) {
            throw new RuntimeException('Consulta de reglas globales inesperada.');
        }
        return new GlobalRuleTestStatement(function (array $params): ?array {
            $this->lookups++;
            return $params[0] === $this->rule['firma'] ? $this->rule : null;
        });
    }
}

$signature = [
    'software' => 'Veeam',
    'codigo' => 'E42',
    'desc_error' => 'No se pudo conectar al repositorio',
];
$rule = [
    'id' => 7,
    'firma' => clasificacion_regla_global_firma($signature),
    'estado' => 'ERROR',
    'severidad' => 'grave',
    'codigo_resultado' => 'REPO_UNREACHABLE',
    'descripcion_resultado' => 'El repositorio no está accesible',
];
$pdo = new GlobalRuleTestPdo($rule);
$incoming = $signature + [
    'estado' => 'REVISION',
    'severidad' => 'normal',
    'resultado_original' => 'FALLO_GRAVE',
    'clasificacion_evidencia' => 'Evidencia original',
    'maquina_virtual' => 'VM-UNO',
    'tarea' => 'Copia diaria',
];

$match = clasificacion_regla_global_obtener($pdo, $incoming);
if (($match['id'] ?? null) !== 7) {
    throw new RuntimeException('No se encontró la regla por software, código y descripción.');
}

$otherEquipment = $incoming;
$otherEquipment['maquina_virtual'] = 'VM-DOS';
$otherEquipment['tarea'] = 'Copia semanal';
if (clasificacion_regla_global_obtener($pdo, $otherEquipment) === null) {
    throw new RuntimeException('La regla no debe depender de equipo, máquina virtual o tarea.');
}

$classified = clasificacion_regla_global_aplicar($incoming, $match);
if ($classified['estado'] !== 'ERROR'
    || $classified['codigo'] !== 'REPO_UNREACHABLE'
    || $classified['desc_error'] !== 'El repositorio no está accesible'
    || $classified['clasificacion_fuente'] !== 'regla_global:7'
    || $classified['resultado_original'] !== 'FALLO_GRAVE'
    || $classified['clasificacion_evidencia'] !== 'Evidencia original') {
    throw new RuntimeException('La regla no aplicó el resultado o no preservó la evidencia original.');
}

$okRule = $rule;
$okRule['estado'] = 'OK';
$okRule['severidad'] = 'normal';
$okRule['codigo_resultado'] = '';
$okRule['descripcion_resultado'] = '';
$pdo->rule = $okRule;
$okMatch = clasificacion_regla_global_obtener($pdo, $incoming);
$classifiedOk = $okMatch !== null ? clasificacion_regla_global_aplicar($incoming, $okMatch) : [];
if ($classifiedOk['estado'] !== 'OK'
    || $classifiedOk['codigo'] !== null
    || $classifiedOk['desc_error'] !== null
    || $classifiedOk['resultado_original'] !== 'FALLO_GRAVE') {
    throw new RuntimeException('Una regla global marcada como OK no se aplicó correctamente.');
}

$differentError = $incoming;
$differentError['codigo'] = 'E99';
if (clasificacion_regla_global_obtener($pdo, $differentError) !== null) {
    throw new RuntimeException('Una regla no debe aplicarse a un código distinto.');
}

$successful = $incoming;
$successful['estado'] = 'OK';
$lookupsBeforeOk = $pdo->lookups;
if (clasificacion_regla_global_obtener($pdo, $successful) !== null || $pdo->lookups !== $lookupsBeforeOk) {
    throw new RuntimeException('Una regla de error no debe sobrescribir copias ya clasificadas como OK.');
}

echo "Reglas globales independientes de equipo/tarea verificadas.\n";
