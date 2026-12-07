<?php
declare(strict_types=1);

/**
 * Caché breve de lecturas pesadas del panel.
 * Se guarda en panel_cache y se invalida al ejecutar cualquier acción POST.
 */
function panel_cache_clave(string $nombre): string
{
    return hash('sha256', 'panel:' . $nombre . ':v1');
}

/** Devuelve la respuesta cacheada o, si no hay, la calcula y la guarda. */
function panel_cache_lectura(string $nombre, int $segundos, ?callable $productor = null): ?array
{
    $clave = panel_cache_clave($nombre);
    try {
        $st = db()->prepare('SELECT payload FROM panel_cache WHERE cache_key=? AND expires_at>NOW()');
        $st->execute([$clave]);
        $payload = $st->fetchColumn();
        if (is_string($payload)) {
            $datos = json_decode($payload, true);
            if (is_array($datos)) {
                return $datos;
            }
        }
    } catch (Throwable $e) {
        // Sin caché se calcula directamente; no es un error para el usuario.
    }
    if ($productor === null) {
        return null;
    }
    $datos = $productor();
    panel_cache_guardar($nombre, $datos, $segundos);
    return $datos;
}

function panel_cache_guardar(string $nombre, array $datos, int $segundos): void
{
    $payload = json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($payload === false) {
        return;
    }
    try {
        $st = db()->prepare('REPLACE INTO panel_cache (cache_key,payload,expires_at)
            VALUES (?,?,DATE_ADD(NOW(), INTERVAL ? SECOND))');
        $st->execute([panel_cache_clave($nombre), $payload, max(1, $segundos)]);
    } catch (Throwable $e) {
        // La petición se sirve igualmente aunque no se pueda cachear.
    }
}

/** Se llama tras cualquier escritura para que el siguiente GET vea datos frescos. */
function panel_cache_invalidar_lecturas(): void
{
    $nombres = ['dashboard_resumen', 'equipos', 'panel_inicio'];
    try {
        $pdo = db();
        foreach ($nombres as $nombre) {
            $st = $pdo->prepare('DELETE FROM panel_cache WHERE cache_key=?');
            $st->execute([panel_cache_clave($nombre)]);
        }
    } catch (Throwable $e) {
        // Nada que invalidar.
    }
    try {
        if (function_exists('copias_sin_recibir_cache_invalidar')) {
            copias_sin_recibir_cache_invalidar(db());
        }
    } catch (Throwable $e) {
        // Nada que invalidar.
    }
}
