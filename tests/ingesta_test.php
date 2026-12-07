<?php
declare(strict_types=1);

/** Pruebas unitarias simples para las reglas puras de nombres y asuntos de ingesta. */
require __DIR__ . '/../src/Backup/IngestionService.php';

$checks = 0;
$same = static function ($expected, $actual, string $case) use (&$checks): void {
    $checks++;
    if ($expected !== $actual) {
        fwrite(STDERR, "{$case}: esperado " . var_export($expected, true) . ', recibido ' . var_export($actual, true) . "\n");
        exit(1);
    }
};
$same(
    ['empresa' => 'HORNO JOAQUIN', 'tipo' => 'usuario', 'programa' => null],
    ingesta_clasificar_nombre('HORNO_JOAQUIN_PC-JOAQUIN'),
    'PC de usuario'
);
$same('servidor', ingesta_clasificar_nombre('ACME_SRV-SQL01')['tipo'], 'servidor SRV');
$same('servidor', ingesta_clasificar_nombre('ACME_SERVIDOR')['tipo'], 'servidor español');
$same('EuroAgro', ingesta_clasificar_nombre('ACME_EuroAgro_v2')['programa'], 'nombre de programa');
$same('usuario', ingesta_clasificar_nombre('DESKTOP-AI8MRE3')['tipo'], 'equipo Windows sin prefijo de cliente');
$same('usuario', ingesta_clasificar_nombre('LAPTOP-LUCIA')['tipo'], 'portátil Windows sin prefijo de cliente');
$same('servidor', ingesta_clasificar_nombre('ESXI-HOST01')['tipo'], 'host VMware sin prefijo de cliente');
$same(null, ingesta_clasificar_nombre('copia nocturna 2026-04-15')['tipo'], 'nombre irreconocible');

$acronis = ingesta_parsear_asunto('Notificación de Acronis True Image de ACME_PC-WS01');
$same('Acronis', $acronis['software'], 'asunto Acronis');
$same('ACME_PC-WS01', $acronis['nombre'], 'equipo Acronis');
$same('ACME', $acronis['sugerido'], 'cliente sugerido Acronis');
$same(null, ingesta_parsear_asunto('Notificación de Acronis True Image de fallo 2026-04-15')['nombre'], 'Acronis sin equipo');

$formatoAcronis = ingesta_parsear_asunto('ACME - PC-VENTAS (WARNING - Notificación de Acronis True Image de PC-VENTAS)');
$same('Acronis', $formatoAcronis['software'], 'asunto Acronis nuevo');
$same('PC-VENTAS', $formatoAcronis['nombre'], 'equipo Acronis nuevo');
$same('ACME', $formatoAcronis['sugerido'], 'cliente Acronis nuevo');

$formatoVeeam = ingesta_parsear_asunto('ACME - SRV-SQL01 ([Success] Copia diaria Veeam - 2026-11-30 23:00)');
$same('Veeam', $formatoVeeam['software'], 'asunto Veeam nuevo');
$same('SRV-SQL01', $formatoVeeam['nombre'], 'equipo Veeam nuevo');
$same('ACME', $formatoVeeam['sugerido'], 'cliente Veeam nuevo');

$veeamEtiquetado = ingesta_parsear_asunto('[Success] FACTIO - PC MARTA - Wednesday, 02 December 2026 09:22:15');
$same('Veeam', $veeamEtiquetado['software'], 'estado inicial Veeam');
$same('PC MARTA', $veeamEtiquetado['nombre'], 'equipo Veeam con fecha al final');
$same('FACTIO', $veeamEtiquetado['sugerido'], 'empresa Veeam con estado inicial');


$iperius = ingesta_parsear_asunto('Copia de seguridad diaria - ACME_SERVER-SQL01 - Iperius Backup');
$same('Iperius', $iperius['software'], 'asunto Iperius');
$same('ACME_SERVER-SQL01', $iperius['nombre'], 'equipo Iperius');
$same(null, ingesta_parsear_asunto('Copia de seguridad diaria - 2026-04-15 - Iperius Backup')['nombre'], 'Iperius sin equipo');

$vmware = ingesta_parsear_asunto('VMware ESXi backup completed');
$same('VMware', $vmware['software'], 'asunto VMware');
$same(null, $vmware['nombre'], 'VMware requiere nombre explícito');

$baseAviso = [
    'message_id' => '<acronis-demo@example.test>',
    'asunto' => 'Notificacion de Acronis True Image de ACME_SRV-ARCHIVO',
    'fecha' => '2026-11-17T01:22:28+01:00',
    'software' => 'Acronis',
    'equipo' => 'ACME_SRV-ARCHIVO',
    'tipo_equipo' => 'SERVIDOR',
    'clasificacion_fuente' => 'n8n_ai_gpt4o_mini',
    'evidencia' => 'La imagen aparece como creada; el error posterior ocurre al consolidar un archivo.',
    'motivo' => 'La copia se creó, pero hay un error de archivo durante la consolidación.',
    'codigo' => '0xb03e9',
];
$ambiguo = ingesta_normalizar(ingesta_adaptar($baseAviso + ['resultado' => 'REVISION']));
$same('REVISION', $ambiguo['estado'], 'el error posterior a una copia creada queda para revisión');
$same('REVISION', $ambiguo['resultado_original'], 'se conserva la clasificación original');
$same('n8n_ai_gpt4o_mini', $ambiguo['clasificacion_fuente'], 'se conserva la fuente de clasificación');
$same($baseAviso['evidencia'], $ambiguo['clasificacion_evidencia'], 'se conserva la evidencia del correo');
$same('ERROR', ingesta_normalizar(ingesta_adaptar($baseAviso + ['resultado' => 'FALLO_GRAVE']))['estado'], 'fallo grave confirmado');
$same('WARNING', ingesta_normalizar(ingesta_adaptar($baseAviso + ['resultado' => 'FALLO_LEVE']))['estado'], 'fallo leve queda como advertencia y no como fallo');
$same('RUNNING', ingesta_normalizar(ingesta_adaptar($baseAviso + ['resultado' => 'EN_CURSO']))['estado'], 'una copia que sigue ejecutandose conserva su estado');
$same('OK', ingesta_normalizar(ingesta_adaptar($baseAviso + ['resultado' => 'CORRECTA']))['estado'], 'copia correcta confirmada');
$same('REVISION', ingesta_normalizar(ingesta_adaptar($baseAviso + ['resultado' => 'DESCONOCIDO']))['estado'], 'resultado sin clasificar pasa a revision');

$conflictoOk = ingesta_normalizar(ingesta_adaptar(array_merge($baseAviso, [
    'asunto' => '[Success] ACME - SRV-ARCHIVO - Backup diario',
    'tag' => 'OK',
    'tag_origen' => 'asunto',
    'resultado' => 'FALLO_GRAVE',
])));
$same('REVISION', $conflictoOk['estado'], 'un TAG de éxito explícito impide confirmar un fallo contradictorio');
$same('FALLO_GRAVE', $conflictoOk['resultado_original'], 'se conserva el resultado original contradictorio');
$same('n8n_tag_conflict', $conflictoOk['clasificacion_fuente'], 'el conflicto queda identificado para revisión');
$same(true, str_contains($conflictoOk['desc_error'], 'asunto indica una copia correcta'), 'se explica el conflicto de clasificación');
$tagAccidental = ingesta_normalizar(ingesta_adaptar(array_merge($baseAviso, [
    'asunto' => 'Backup status OK? Acronis report',
    'tag' => 'OK',
    'tag_origen' => 'asunto',
    'resultado' => 'FALLO_GRAVE',
])));
$same('ERROR', $tagAccidental['estado'], 'un OK sin marcador explícito no altera una clasificación de fallo');

$same('SRV-DATOS', ingesta_limpiar_hostname('SRV-DATOS.empresa.local'), 'limpia sufijo .local en hostname');
$same('192.168.1.10', ingesta_limpiar_hostname('192.168.1.10'), 'conserva IPv4 intacta');
$same('srvsql01', ingesta_normalizar_clave_equipo('SRV-SQL_01.empresa.local'), 'normaliza clave de equipo');
$same('el cortijo', ingesta_normalizar_cliente('El Cortijo S.L.U.'), 'normaliza nombre de cliente sin forma jurídica');

$cuerpoPrioridad = ingesta_normalizar(ingesta_adaptar([
    'message_id' => '<iperius-cuerpo@example.test>',
    'asunto' => 'Copia de seguridad diaria - TAREA-CLIENTE - Iperius Backup',
    'fecha' => '2026-11-17T01:22:28+01:00',
    'software' => 'Iperius',
    'equipo' => 'COPIAS-PC.dominio.local',
    'equipo_origen' => 'cuerpo',
    'resultado' => 'FALLO_GRAVE',
    'motivo' => 'Error de corrupción en archivo destino',
]));
$same('COPIAS-PC', $cuerpoPrioridad['nombre'], 'prioriza equipo del cuerpo y limpia dominio');
$same('critico', $cuerpoPrioridad['severidad'], 'escala a crítico ante corrupción');
$same('Error de corrupción en archivo destino', $cuerpoPrioridad['desc_error'], 'desc_error sin prefijo redundante cuando hay motivo');

$same(true, ingesta_nombre_es_cliente('FACTIO', 'FACTIO'), 'detecta el cliente como nombre de equipo');
$same(true, ingesta_nombre_es_cliente('FACTIO', 'ASESORES TRIBUTARIOS FACTIO SL'), 'detecta el cliente con forma jurídica');
$same(false, ingesta_nombre_es_cliente('PC TRINI', 'ASESORES TRIBUTARIOS FACTIO SL'), 'un hostname real no es el cliente');
$same('PC TRINI', ingesta_equipo_desde_tarea('PC TRINI'), 'extrae el equipo del nombre de la tarea');
$same('LAPTOP-ANA', ingesta_equipo_desde_tarea('Copia diaria LAPTOP-ANA'), 'extrae el equipo de una tarea con texto');
$same(null, ingesta_equipo_desde_tarea('Copia diaria'), 'una tarea sin hostname no inventa un equipo');
$same(null, ingesta_equipo_desde_tarea('Backup diario'), 'una tarea genérica no inventa un equipo');

$clienteComoEquipo = ingesta_normalizar(ingesta_adaptar([
    'message_id' => '<factio-pc-trini@example.test>',
    'asunto' => '[Success] FACTIO - Wednesday, 02 December 2026 08:39:15',
    'fecha' => '2026-12-02T08:39:15+01:00',
    'software' => 'Veeam',
    'cliente' => 'ASESORES TRIBUTARIOS FACTIO SL',
    'equipo' => 'FACTIO',
    'tarea' => 'PC TRINI',
    'resultado' => 'CORRECTA',
    'clasificacion_fuente' => 'n8n_ai_gpt4o_mini',
]));
$same('PC TRINI', $clienteComoEquipo['nombre'], 'usa la tarea como equipo cuando el aviso solo trae el cliente');
$same('PC TRINI', $clienteComoEquipo['tarea'], 'conserva la tarea original en la copia');
$same('ASESORES TRIBUTARIOS FACTIO SL', $clienteComoEquipo['sugerido'], 'conserva el cliente sugerido');

$sinHostEnTarea = ingesta_normalizar(ingesta_adaptar([
    'message_id' => '<factio-sin-host@example.test>',
    'asunto' => '[Success] FACTIO',
    'fecha' => '2026-12-02T08:48:00+01:00',
    'software' => 'Veeam',
    'cliente' => 'FACTIO',
    'equipo' => 'FACTIO',
    'tarea' => 'Copia diaria',
    'resultado' => 'CORRECTA',
]));
$same('FACTIO', $sinHostEnTarea['nombre'], 'sin hostname en la tarea mantiene el nombre recibido para revisión manual');

echo "{$checks} comprobaciones de ingesta correctas.\n";
