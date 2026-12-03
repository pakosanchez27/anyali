<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Los cuidadores con acceso a un perfil deben poder registrar y editar sus cuidados.
        DB::table('child_permissions')
            ->where('can_view', true)
            ->update(['can_create' => true, 'can_edit' => true]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // No es posible distinguir los permisos originales; se conserva el acceso concedido.
    }
};
