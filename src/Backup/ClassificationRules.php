<?php
declare(strict_types=1);

function clasificacion_regla_global_firma(array $entrada): string
{
    return hash('sha256', serialize([
        (string) ($entrada['software'] ?? ''),
        (string) ($entrada['codigo'] ?? ''),
        (string) ($entrada['desc_error'] ?? ''),
    ]));
}

function clasificacion_regla_global_obtener(PDO $pdo, array $entrada): ?array
{
    $software = (string) ($entrada['software'] ?? '');
    $codigo = (string) ($entrada['codigo'] ?? '');
    $descripcion = (string) ($entrada['desc_error'] ?? '');
    if (($entrada['estado'] ?? '') === 'OK' || $software === '' || ($codigo === '' && $descripcion === '')) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT id,estado,severidad,codigo_resultado,descripcion_resultado
        FROM clasificacion_reglas WHERE firma=? LIMIT 1 FOR UPDATE');
    $stmt->execute([clasificacion_regla_global_firma($entrada)]);
    $rule = $stmt->fetch(PDO::FETCH_ASSOC);
    return is_array($rule) ? $rule : null;
}

function clasificacion_regla_global_guardar(PDO $pdo, array $entrada, array $resultado, string $usuario): int
{
    $software = (string) ($entrada['software'] ?? '');
    $codigo = (string) ($entrada['codigo'] ?? '');
    $descripcion = (string) ($entrada['desc_error'] ?? '');
    if ($software === '' || ($codigo === '' && $descripcion === '')) {
        throw new InvalidArgumentException('Falta software y un código o descripción para crear una regla global.');
    }

    $firma = clasificacion_regla_global_firma($entrada);
    $stmt = $pdo->prepare('INSERT INTO clasificacion_reglas
        (firma,software,codigo_entrada,descripcion_entrada,estado,severidad,codigo_resultado,descripcion_resultado,creada_por,actualizada_por)
        VALUES (?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE estado=VALUES(estado),severidad=VALUES(severidad),
            codigo_resultado=VALUES(codigo_resultado),descripcion_resultado=VALUES(descripcion_resultado),
            actualizada_por=VALUES(actualizada_por),actualizada_en=NOW()');
    $stmt->execute([
        $firma,
        $software,
        $codigo,
        $descripcion,
        strtoupper((string) ($resultado['estado'] ?? '')),
        (string) ($resultado['severidad'] ?? 'normal'),
        (string) ($resultado['codigo'] ?? ''),
        (string) ($resultado['desc_error'] ?? ''),
        $usuario,
        $usuario,
    ]);

    $find = $pdo->prepare('SELECT id FROM clasificacion_reglas WHERE firma=? LIMIT 1');
    $find->execute([$firma]);
    $id = $find->fetchColumn();
    if ($id === false) {
        throw new RuntimeException('No se pudo recuperar la regla global guardada.');
    }
    return (int) $id;
}

function clasificacion_regla_global_aplicar(array $datos, array $regla): array
{
    $estado = strtoupper((string) $regla['estado']);
    $datos['estado'] = $estado;
    $datos['severidad'] = $estado === 'ERROR' ? (string) $regla['severidad'] : 'normal';
    $datos['codigo'] = $estado === 'OK' || (string) $regla['codigo_resultado'] === ''
        ? null
        : (string) $regla['codigo_resultado'];
    $datos['desc_error'] = $estado === 'OK' || (string) $regla['descripcion_resultado'] === ''
        ? null
        : (string) $regla['descripcion_resultado'];
    $datos['clasificacion_fuente'] = 'regla_global:' . (int) $regla['id'];
    return $datos;
}

function clasificacion_regla_global_listar(PDO $pdo): array
{
    return $pdo->query('SELECT id,software,codigo_entrada,descripcion_entrada,estado,severidad,
            codigo_resultado,descripcion_resultado,actualizada_en
        FROM clasificacion_reglas ORDER BY actualizada_en DESC,id DESC')->fetchAll(PDO::FETCH_ASSOC);
}
