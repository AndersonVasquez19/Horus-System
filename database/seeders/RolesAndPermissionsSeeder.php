<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

final class RolesAndPermissionsSeeder extends Seeder
{
    /** @var list<string> */
    public const STAFF_ROLES = ['admin', 'coordinador', 'secretaria'];

    /** @var list<string> */
    public const CRITICAL_PERMISSIONS = [
        'usuarios.ver',
        'usuarios.asignar-roles',
        'roles.ver',
        'roles.editar',
    ];

    /** @var list<string> */
    public const PERMISSIONS = [
        'estudiantes.ver',
        'estudiantes.crear',
        'estudiantes.editar',
        'estudiantes.eliminar',
        'estudiantes.restaurar',
        'cursos.ver',
        'cursos.crear',
        'cursos.editar',
        'cursos.eliminar',
        'cursos.restaurar',
        'cursos.publicar',
        'convocatorias.ver',
        'convocatorias.crear',
        'convocatorias.editar',
        'convocatorias.cerrar',
        'matriculas.ver',
        'matriculas.crear',
        'matriculas.editar',
        'matriculas.anular',
        'matriculas.restaurar',
        'matriculas.eliminar',
        'matriculas.exportar',
        'matriculas.exportar-listas',
        'pagos.ver',
        'pagos.planificar',
        'pagos.registrar',
        'pagos.confirmar',
        'pagos.reversar',
        'certificados.ver',
        'certificados.emitir',
        'certificados.anular',
        'reclamaciones.ver',
        'reclamaciones.gestionar',
        'reclamaciones.responder',
        'reportes.ver',
        'reportes.exportar.excel',
        'reportes.exportar.pdf',
        'usuarios.ver',
        'usuarios.crear',
        'usuarios.editar',
        'usuarios.eliminar',
        'usuarios.asignar-roles',
        'roles.ver',
        'roles.crear',
        'roles.editar',
        'roles.eliminar',
        'auditoria.ver',
        'auditoria.exportar',
    ];

    /** @var list<string> */
    public const COORDINADOR_PERMISSIONS = [
        'estudiantes.ver',
        'estudiantes.crear',
        'estudiantes.editar',
        'cursos.ver',
        'cursos.crear',
        'cursos.editar',
        'convocatorias.ver',
        'convocatorias.crear',
        'convocatorias.editar',
        'convocatorias.cerrar',
        'matriculas.ver',
        'matriculas.crear',
        'matriculas.editar',
        'matriculas.restaurar',
        'pagos.ver',
        'pagos.registrar',
        'certificados.ver',
        'certificados.emitir',
        'reportes.ver',
        'reportes.exportar.excel',
        'reportes.exportar.pdf',
    ];

    /** @var list<string> */
    public const SECRETARIA_PERMISSIONS = [
        'estudiantes.ver',
        'estudiantes.crear',
        'cursos.ver',
        'convocatorias.ver',
        'matriculas.ver',
        'matriculas.crear',
        'pagos.ver',
        'pagos.registrar',
        'certificados.ver',
        'reportes.ver',
    ];

    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (self::PERMISSIONS as $permissionName) {
            Permission::firstOrCreate([
                'name' => $permissionName,
                'guard_name' => 'web',
            ]);
        }

        $matrix = [
            'admin' => self::PERMISSIONS,
            'coordinador' => self::COORDINADOR_PERMISSIONS,
            'secretaria' => self::SECRETARIA_PERMISSIONS,
        ];

        foreach ($matrix as $roleName => $permissions) {
            Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web'])
                ->syncPermissions($permissions);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
