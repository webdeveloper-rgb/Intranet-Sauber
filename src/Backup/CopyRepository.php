<?php
declare(strict_types=1);


/**
 * Consultas y conversion de registros del historial de copias, notas y equipos sin copia reciente.
 */
function copia_fila(array $row): array
{
    foreach (['id', 'revisado'] as $key)
        $row[$key] = (int) $row[$key];
    $row['intentos'] = $row['intentos'] !== null ? (int) $row['intentos'] : null;
    $row['notas'] = [];
    return $row;
}

const SQL_COPIA = "SELECT id, DATE_FORMAT(fecha,'%Y-%m-%d %H:%i') AS fecha, cliente,
    COALESCE((SELECT nombre FROM equipos WHERE id=copias.equipo_id),equipo) AS equipo,
    equipo AS nombre_recibido, maquina_virtual, tarea, equipo_id,
    (SELECT cliente_id FROM equipos WHERE id=copias.equipo_id) AS cliente_id,
    estado, severidad, desc_error,
    codigo, resultado_original, clasificacion_fuente, clasificacion_evidencia,
    software, destino, tamano, duracion, tipo, programa, intentos, revisado, revisado_por,
    DATE_FORMAT(fecha,'%Y-%m-%d %H:%i:%s') AS cursor_fecha,
    DATE_FORMAT(revisado_fecha,'%Y-%m-%d %H:%i') AS revisado_fecha, revision_desc, seg,
    DATE_FORMAT(recordar,'%Y-%m-%d') AS recordar FROM copias";

function copia_notas_de(array $ids): array
{
    if (!$ids)
        return [];
    $in = implode(',', array_fill(0, count($ids), '?'));
    $query = db()->prepare("SELECT copia_id, usuario, texto, DATE_FORMAT(fecha,'%Y-%m-%d %H:%i') AS fecha
        FROM notas WHERE copia_id IN ($in) ORDER BY fecha,id");
    $query->execute($ids);
    $notes = [];
    foreach ($query as $note) {
        $notes[(int) $note['copia_id']][] = ['usuario' => $note['usuario'], 'texto' => $note['texto'], 'fecha' => $note['fecha']];
    }
    return $notes;
}

function copia_obtener(int $id): ?array
{
    $query = db()->prepare(SQL_COPIA . ' WHERE id=?');
    $query->execute([$id]);
    $row = $query->fetch();
    if (!$row)
        return null;
    $row = copia_fila($row);
    $row['notas'] = copia_notas_de([$id])[$id] ?? [];
    return $row;
}

function copias_sin_recibir(PDO $pdo): array
{
    $sql = "SELECT CONCAT('sin-copia-', e.id) AS id,e.id AS equipo_id,
            DATE_FORMAT(NOW(),'%Y-%m-%d %H:%i') AS fecha,
            DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL d.dias DAY),'%Y-%m-%d') AS fecha_esperada,
            c.nombre AS cliente, e.nombre AS equipo, e.tipo, e.programa, e.software,
            DATE_FORMAT(cp.ultima,'%Y-%m-%d %H:%i') AS ultima_copia,
            TIMESTAMPDIFF(HOUR, COALESCE(cp.ultima,e.creado), NOW()) AS horas_sin_copia,
            'ERROR' AS estado,
            'critico' AS severidad,
            CONCAT('ERROR CRÍTICO: sin copia esperada el ',
                DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL d.dias DAY),'%Y-%m-%d'),
                ' · han pasado ',
                TIMESTAMPDIFF(HOUR, COALESCE(cp.ultima,e.creado), NOW()),
                ' h (',
                CASE
                    WHEN TIMESTAMPDIFF(HOUR, COALESCE(cp.ultima,e.creado), NOW()) >= 72 THEN '72 h+'
                    WHEN TIMESTAMPDIFF(HOUR, COALESCE(cp.ultima,e.creado), NOW()) >= 48 THEN '48 h+'
                    ELSE '24 h+'
                END,
                '). Última copia: ',
                COALESCE(DATE_FORMAT(cp.ultima,'%Y-%m-%d %H:%i'),'nunca')) AS desc_error,
            'SIN_COPIA' AS codigo, NULL AS destino, NULL AS tamano, NULL AS duracion,
            NULL AS intentos, 0 AS revisado, NULL AS revisado_por, NULL AS revisado_fecha,
            NULL AS revision_desc, NULL AS seg, NULL AS recordar, NULL AS notas
        FROM equipos e
        INNER JOIN clientes c ON c.id=e.cliente_id AND c.activo=1 AND c.tiene_satbk=1
        LEFT JOIN (SELECT equipo_id, MAX(fecha) AS ultima FROM copias
            WHERE equipo_id IS NOT NULL AND (codigo IS NULL OR codigo <> 'SIN_COPIA') GROUP BY equipo_id) cp
            ON cp.equipo_id=e.id
        INNER JOIN (
            SELECT 1 AS dias UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
            UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7
        ) d ON DATE_SUB(CURDATE(), INTERVAL d.dias DAY) > DATE(COALESCE(cp.ultima,e.creado))
            AND DATE_ADD(DATE_SUB(CURDATE(), INTERVAL d.dias DAY), INTERVAL 1 DAY) <= NOW()
            AND TIMESTAMPDIFF(HOUR, COALESCE(cp.ultima,e.creado), NOW()) >= 24
            AND SUBSTRING(e.dias_copia,
                MOD(DAYOFWEEK(DATE_SUB(CURDATE(), INTERVAL d.dias DAY)) + 5,7) + 1,1)='1'
        WHERE e.vigilar=1
            AND NOT EXISTS (
                SELECT 1 FROM (
                    SELECT 1 AS dias UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
                    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7
                ) reciente
                WHERE reciente.dias < d.dias
                    AND DATE_SUB(CURDATE(), INTERVAL reciente.dias DAY) > DATE(COALESCE(cp.ultima,e.creado))
                    AND DATE_ADD(DATE_SUB(CURDATE(), INTERVAL reciente.dias DAY), INTERVAL 1 DAY) <= NOW()
                    AND TIMESTAMPDIFF(HOUR, COALESCE(cp.ultima,e.creado), NOW()) >= 24
                    AND SUBSTRING(e.dias_copia,
                        MOD(DAYOFWEEK(DATE_SUB(CURDATE(), INTERVAL reciente.dias DAY)) + 5,7) + 1,1)='1'
            )
        ORDER BY e.nombre,e.id";
    return $pdo->query($sql)->fetchAll();
}

/** Guarda una sola incidencia crítica por equipo y día de copia esperado.
 * La consulta sigue devolviendo el estado actual para los indicadores, pero el
 * historial se apoya ya en la tabla copias y conserva la trazabilidad.
 */
function copias_sin_recibir_registrar(PDO $pdo, array $rows, bool $limpiarObsoletas = false): void
{
    if ($limpiarObsoletas) {
        $huellasEsperadas = [];
        foreach ($rows as $row) {
            $equipoId = (int) ($row['equipo_id'] ?? 0);
            $esperada = (string) ($row['fecha_esperada'] ?? '');
            if ($equipoId > 0 && preg_match('/^\d{4}-\d{2}-\d{2}$/D', $esperada)) {
                $huellasEsperadas[] = sha1("sin-copia:{$equipoId}:{$esperada}");
            }
        }
        if (!$huellasEsperadas) {
            $pdo->exec("DELETE FROM copias WHERE codigo='SIN_COPIA'");
        } else {
            $placeholders = implode(',', array_fill(0, count($huellasEsperadas), '?'));
            $pdo->prepare("DELETE FROM copias WHERE codigo='SIN_COPIA' AND (huella IS NULL OR huella NOT IN ($placeholders))")
                ->execute($huellasEsperadas);
        }
    }
    if (!$rows) return;
    $insert = $pdo->prepare("INSERT IGNORE INTO copias
        (fecha,cliente,equipo,equipo_id,huella,estado,severidad,desc_error,codigo,
         resultado_original,clasificacion_fuente,clasificacion_evidencia,software,tipo,programa)
        VALUES (?,?,?,?,?,'ERROR','critico',?,'SIN_COPIA','SIN_COPIA',
         'sistema:copias-esperadas',?, ?,?,?)");
    foreach ($rows as $row) {
        $equipoId = (int) ($row['equipo_id'] ?? 0);
        $esperada = (string) ($row['fecha_esperada'] ?? '');
        if ($equipoId < 1 || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $esperada)) continue;
        $huella = sha1("sin-copia:{$equipoId}:{$esperada}");
        $insert->execute([
            (string) $row['fecha'] . ':00', (string) $row['cliente'], (string) $row['equipo'], $equipoId, $huella,
            (string) $row['desc_error'], "Copia esperada el {$esperada} sin recibir tras 24 horas.",
            $row['software'] ?: null, $row['tipo'] ?: null, $row['programa'] ?: null,
        ]);
    }
}

function copias_sin_recibir_cache(PDO $pdo): array
{
    $key = hash('sha256', 'copias_sin_recibir:v6');
    $st = $pdo->prepare('SELECT payload FROM panel_cache WHERE cache_key=? AND expires_at>NOW()');
    $st->execute([$key]);
    $payload = $st->fetchColumn();
    if (is_string($payload)) {
        $cached = json_decode($payload, true);
        if (is_array($cached)) {
            return $cached;
        }
    }

    $rows = copias_sin_recibir($pdo);
    copias_sin_recibir_registrar($pdo, $rows, true);
    $payload = json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($payload === false) {
        throw new RuntimeException('No se pudo serializar la caché de equipos sin copia.');
    }
    $st = $pdo->prepare('REPLACE INTO panel_cache (cache_key,payload,expires_at) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 60 SECOND))');
    $st->execute([$key, $payload]);
    return $rows;
}

function copias_sin_recibir_cache_invalidar(PDO $pdo): void
{
    $key = hash('sha256', 'copias_sin_recibir:v6');
    $pdo->prepare('DELETE FROM panel_cache WHERE cache_key=?')->execute([$key]);
}
