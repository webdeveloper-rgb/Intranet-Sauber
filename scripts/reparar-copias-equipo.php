<?php
declare(strict_types=1);

/**
 * Repara copias cuyo "nombre recibido" era el cliente (FACTIO) y que por eso
 * quedaron adscritas a un único equipo. Usa el hostname de la tarea (PC TRINI).
 *
 * Uso:
 *   php scripts/reparar-copias-equipo.php          # solo muestra los cambios
 *   php scripts/reparar-copias-equipo.php --apply  # aplica los cambios
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../src/bootstrap.php';
require_once __DIR__ . '/../src/Backup/IngestionService.php';

$aplicar = in_array('--apply', $argv, true);
$pdo = db();

$equiposPorNombre = $pdo->prepare('SELECT id,cliente_id FROM equipos WHERE nombre=? LIMIT 3');
$nombreCliente = $pdo->prepare('SELECT nombre FROM clientes WHERE id=?');

$planes = [];
foreach ([
    'copias' => 'SELECT cp.id,cp.equipo,cp.tarea,cp.equipo_id,cp.cliente,e.cliente_id
            FROM copias cp LEFT JOIN equipos e ON e.id=cp.equipo_id
            WHERE cp.tarea IS NOT NULL AND cp.tarea<>\'\' AND cp.equipo IS NOT NULL',
    'correo_copias' => 'SELECT cc.id,cc.nombre_recibido AS equipo,cc.tarea,cc.equipo_id,NULL AS cliente,e.cliente_id
            FROM correo_copias cc LEFT JOIN equipos e ON e.id=cc.equipo_id
            WHERE cc.tarea IS NOT NULL AND cc.tarea<>\'\' AND cc.nombre_recibido IS NOT NULL',
] as $tabla => $sql) {
    foreach ($pdo->query($sql) as $fila) {
        $cliente = null;
        if ($fila['cliente_id'] !== null) {
            $nombreCliente->execute([$fila['cliente_id']]);
            $cliente = $nombreCliente->fetchColumn() ?: ($fila['cliente'] ?? null);
        }
        if (!ingesta_nombre_es_cliente((string) $fila['equipo'], $cliente)) {
            continue;
        }
        $equipoReal = ingesta_equipo_desde_tarea((string) $fila['tarea']);
        if ($equipoReal === null) {
            continue;
        }
        $equiposPorNombre->execute([$equipoReal]);
        $candidatos = $equiposPorNombre->fetchAll(PDO::FETCH_ASSOC);
        if (count($candidatos) !== 1) {
            continue; // ambiguo: mejor dejarlo para revisión manual
        }
        $destino = (int) $candidatos[0]['id'];
        if ($destino === (int) $fila['equipo_id']) {
            continue;
        }
        if ($cliente !== null && $candidatos[0]['cliente_id'] !== null
            && (int) $candidatos[0]['cliente_id'] !== (int) $fila['cliente_id']) {
            continue; // no mover copias entre clientes
        }
        $planes[$tabla][] = ['id' => (int) $fila['id'], 'equipo_id' => $destino,
            'cliente' => $cliente, 'equipo_real' => $equipoReal, 'anterior' => (int) $fila['equipo_id']];
    }
}

$total = 0;
foreach ($planes as $tabla => $filas) {
    $total += count($filas);
    foreach ($filas as $fila) {
        echo ($aplicar ? 'REPARADA' : 'PENDIENTE') . " {$tabla} #{$fila['id']}: "
            . "equipo {$fila['anterior']} -> {$fila['equipo_id']} ({$fila['equipo_real']})\n";
    }
}
if ($total === 0) {
    echo "No hay copias que necesiten reparación.\n";
    exit(0);
}
if (!$aplicar) {
    echo "\nVista previa: {$total} copias. Para aplicar los cambios ejecuta: php scripts/reparar-copias-equipo.php --apply\n";
    exit(0);
}

$pdo->beginTransaction();
try {
    foreach ($planes as $tabla => $filas) {
        if ($tabla === 'copias') {
            $st = $pdo->prepare('UPDATE copias SET equipo_id=?, cliente=COALESCE(?,cliente) WHERE id=?');
        } else {
            $st = $pdo->prepare('UPDATE correo_copias SET equipo_id=? WHERE id=?');
        }
        foreach ($filas as $fila) {
            $st->execute($tabla === 'copias'
                ? [$fila['equipo_id'], $fila['cliente'], $fila['id']]
                : [$fila['equipo_id'], $fila['id']]);
        }
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Error al reparar: ' . $e->getMessage() . "\n");
    exit(1);
}
echo "\nReparadas {$total} copias.\n";
