<?php
declare(strict_types=1);

/**
 * Última versión del agente (Monitor-Equipos) publicada en el repositorio de actualizaciones.
 * Es el mismo manifiesto update.json que consulta el propio agente.
 */
const AGENTE_MANIFIESTO_URL = 'https://github.com/webdeveloper-rgb/agent-updates/releases/latest/download/update.json';

/** Devuelve la versión si tiene formato numérico X.Y[.Z[.W]]; si no, null. */
function agente_version_valida(mixed $version): ?string
{
    if (!is_string($version)) {
        return null;
    }
    $version = trim($version);
    return preg_match('/\A\d{1,5}(?:\.\d{1,5}){1,3}\z/', $version) === 1 ? $version : null;
}

/** Descarga el manifiesto y devuelve su versión, o null si no se puede obtener. */
function agente_version_publicada_descargar(): ?string
{
    if (!function_exists('curl_init')) {
        return null;
    }
    $url = (string) cfg('agent_manifest_url', AGENTE_MANIFIESTO_URL);
    if (!str_starts_with($url, 'https://')) {
        return null;
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true, // GitHub redirige la descarga a su CDN de assets
        CURLOPT_MAXREDIRS => 3,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_USERAGENT => 'Intranet-Sauber',
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
    ]);
    $res = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if (!is_string($res) || $status !== 200 || strlen($res) > 65536) {
        return null;
    }
    $json = json_decode($res, true);
    return is_array($json) ? agente_version_valida($json['version'] ?? null) : null;
}

/**
 * Última versión publicada del agente. Se cachea 1 h; si GitHub no responde se
 * recuerda el fallo 5 min para no frenar el panel con un intento por petición.
 */
function agente_version_publicada(): ?string
{
    try {
        $cacheado = panel_cache_lectura('agente_version_publicada', 3600);
        if ($cacheado !== null) {
            return agente_version_valida($cacheado['version'] ?? null);
        }
        $version = agente_version_publicada_descargar();
        panel_cache_guardar('agente_version_publicada', ['version' => $version], $version !== null ? 3600 : 300);
        return $version;
    } catch (Throwable $e) {
        // Dato informativo: nunca debe impedir que el panel cargue.
        error_log('[copias] última versión del agente no disponible: ' . $e->getMessage());
        return null;
    }
}
