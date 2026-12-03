<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Http\Requests\UpdateMatriculaRequest;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\CreaConvocatorias;
use Tests\Support\LlamaMatriculasDelPanel;
use Tests\TestCase;

class MatriculaOperationsTest extends TestCase
{
    use CreaConvocatorias;
    use LlamaMatriculasDelPanel;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertIsolatedTestDatabase();
        config(['matricula-mail.enabled' => false]);
        Http::preventStrayRequests();
    }

    public static function transitions(): iterable
    {
        foreach (['pendiente', 'pagada', 'anulada'] as $from) {
            foreach (['pendiente', 'pagada', 'anulada'] as $to) {
                if (($to === 'pagada' && $from !== 'pagada') || ($from === 'pagada' && $to === 'pendiente')) {
                    continue;
                }
                foreach ([false, true] as $transfer) {
                    yield "$from -> $to / transfer=".(int) $transfer => [$from, $to, $transfer];
                }
            }
        }
    }

    #[DataProvider('transitions')]
    public function test_state_and_transfer_matrix_preserves_seats_on_repetition(string $from, string $to, bool $transfer): void
    {
        [$student, $source, $enrollment] = $this->enrollment($from);
        $target = $transfer ? $this->course('TARGET') : $source;
        $notifications = DB::table('matricula_notifications')->count();
        $this->actingAs($this->adminUser());
        $payload = $this->data($student, $target, $to) + ($to === 'anulada' ? ['motivo' => 'Cambio de estado en prueba'] : []);
        for ($attempt = 0; $attempt < 2; $attempt++) {
            $this->panelMatriculas('PUT', (string) $enrollment->id, $payload)->assertOk();
            $this->assertSame($to, $enrollment->fresh()->estado);
            $this->assertSame($target->id, $enrollment->fresh()->curso_id);
            $this->assertSeats($source);
            $this->assertSeats($target);
            $this->assertSame($notifications, DB::table('matricula_notifications')->count());
        }
        Http::assertNothingSent();
    }

    public static function staleBindings(): iterable
    {
        yield 'already reactivated' => [false];
        yield 'already transferred' => [true];
    }

    #[DataProvider('staleBindings')]
    public function test_stale_binding_does_not_reject_an_edit_that_needs_no_new_seat(bool $transfer): void
    {
        [$student, $source, $enrollment] = $this->enrollment($transfer ? 'pendiente' : 'anulada');
        $target = $transfer ? $this->course('TARGET', 1) : $source;
        if (! $transfer) {
            $source->update(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        }
        $this->actingAs($this->adminUser());
        // Between route binding and validation, on ONE connection: no concurrency claim.
        $this->app->resolving(UpdateMatriculaRequest::class, function () use ($enrollment, $source, $target, $transfer): void {
            if ($transfer) {
                $source->increment('cupos_disponibles');
            }
            $target->decrement('cupos_disponibles');
            Matricula::whereKey($enrollment->id)->update(['estado' => 'pendiente', 'curso_id' => $target->id]);
        });
        $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'))
            ->assertOk();
        $this->assertSame('pendiente', $enrollment->fresh()->estado);
        $this->assertSeats($source);
        $this->assertSeats($target);
        $this->assertSame(0, $target->fresh()->cupos_disponibles);
    }

    public static function parentConditions(): iterable
    {
        yield 'active' => ['activo', 'activo', null];
        yield 'inactive student' => ['inactivo', 'activo', null];
        yield 'inactive course' => ['activo', 'inactivo', null];
        yield 'archived course' => ['activo', 'archivado', null];
        yield 'mixed inactive archived' => ['inactivo', 'archivado', null];
        yield 'deleted student' => ['activo', 'activo', 'student'];
        yield 'deleted course' => ['activo', 'activo', 'course'];
    }

    #[DataProvider('parentConditions')]
    public function test_transfer_and_reactivation_require_eligible_parents(string $studentState, string $courseState, ?string $deleted): void
    {
        [$student, $source, $enrollment] = $this->enrollment('anulada');
        $target = $this->course('TARGET');
        $student->update(['estado' => $studentState]);
        $target->update(['estado' => $courseState]);
        if ($deleted !== null) {
            ($deleted === 'student' ? $student : $target)->delete();
        }
        $response = $this->actingAs($this->adminUser())->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'));
        if ($deleted !== null || $studentState !== 'activo' || $courseState !== 'activo') {
            $response->assertUnprocessable()->assertJsonValidationErrors($deleted === 'student' || $studentState !== 'activo' ? 'estudiante_id' : 'curso_id');
            $this->assertSame('anulada', $enrollment->fresh()->estado);
            $this->assertSame($source->id, $enrollment->fresh()->curso_id);
        } else {
            $response->assertOk();
            $this->assertSame('pendiente', $enrollment->fresh()->estado);
            $this->assertSame($target->id, $enrollment->fresh()->curso_id);
        }
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    public static function restorationConditions(): iterable
    {
        foreach (self::parentConditions() as $name => $condition) {
            foreach (['pendiente', 'pagada', 'anulada'] as $state) {
                yield "$name / $state" => [$state, ...$condition];
            }
        }
    }

    #[DataProvider('restorationConditions')]
    public function test_restore_requires_eligible_parents_only_for_current_occupation(string $state, string $studentState, string $courseState, ?string $deleted): void
    {
        [$student, $course, $enrollment] = $this->enrollment($state);
        $this->actingAs($this->adminUser())->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Eliminación temporal'])->assertOk();
        $this->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Repetición'])->assertNotFound();
        $student->update(['estado' => $studentState]);
        $course->update(['estado' => $courseState]);
        if ($deleted !== null) {
            ($deleted === 'student' ? $student : $course)->delete();
        }
        if ($state !== 'anulada' && ($deleted !== null || $studentState !== 'activo' || $courseState !== 'activo')) {
            $this->panelMatriculas('POST', $enrollment->id.'/restaurar')->assertUnprocessable();
            $this->assertSoftDeleted($enrollment);
            $this->assertSame($state, $enrollment->fresh()->estado);
            $this->assertSame(2, $course->fresh()->cupos_disponibles);
            $this->assertSeats($course);

            return;
        }
        $this->panelMatriculas('POST', $enrollment->id.'/restaurar')->assertOk();
        $this->assertSame($state, $enrollment->fresh()->estado);
        $this->assertNotSoftDeleted($enrollment);
        $this->assertSeats($course);
        $this->panelMatriculas('POST', $enrollment->id.'/restaurar')->assertNotFound();
        $this->assertSeats($course);
        $this->assertDatabaseCount('matricula_notifications', $state === 'anulada' ? 0 : 1);
    }

    public static function rollbackOperations(): iterable
    {
        yield 'annul' => ['anular', 'updating'];
        yield 'delete' => ['destroy', 'deleting'];
        yield 'restore' => ['restaurar', 'restoring'];
        yield 'transfer and reactivate' => ['update', 'updating'];
        yield 'transfer occupied seat' => ['transfer', 'updating'];
    }

    #[DataProvider('rollbackOperations')]
    public function test_failure_rolls_back_state_relations_and_seats(string $operation, string $event): void
    {
        [$student, $source, $enrollment] = $this->enrollment($operation === 'update' ? 'anulada' : 'pendiente');
        $target = $this->course('TARGET');
        $this->actingAs($this->adminUser());
        if ($operation === 'restaurar') {
            $this->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Preparación de rollback'])->assertOk();
        }
        $before = DB::table('matriculas')->where('id', $enrollment->id)->first();
        $sourceSeats = $source->fresh()->cupos_disponibles;
        $targetSeats = $target->fresh()->cupos_disponibles;
        $notifications = DB::table('matricula_notifications')->count();
        $eventName = "eloquent.$event: ".Matricula::class;
        Event::listen($eventName, static function (): void {
            throw new RuntimeException('Simulated write failure');
        });
        $this->withoutExceptionHandling();
        try {
            match ($operation) {
                'update', 'transfer' => $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente')),
                'destroy' => $this->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Fallo simulado']),
                'anular' => $this->panelMatriculas('POST', $enrollment->id.'/anular', ['motivo' => 'Fallo simulado']),
                default => $this->panelMatriculas('POST', $enrollment->id.'/'.$operation),
            };
            $this->fail('Expected simulated failure');
        } catch (RuntimeException $error) {
            $this->assertSame('Simulated write failure', $error->getMessage());
        } finally {
            Event::forget($eventName);
        }
        $this->assertEquals($before, DB::table('matriculas')->where('id', $enrollment->id)->first());
        $this->assertSame($sourceSeats, $source->fresh()->cupos_disponibles);
        $this->assertSame($targetSeats, $target->fresh()->cupos_disponibles);
        $this->assertSeats($source);
        $this->assertSeats($target);
        $this->assertDatabaseCount('matricula_notifications', $notifications);
    }

    public function test_mixed_transfer_and_annul_cannot_bypass_permission(): void
    {
        [$student, $source, $enrollment] = $this->enrollment('pagada');
        $target = $this->course('TARGET');
        $this->adminUser();
        $editor = User::factory()->create();
        $editor->assignRole('coordinador');
        $this->actingAs($editor)->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'anulada') + ['motivo' => 'Sin permiso'])->assertForbidden();
        $this->assertSame($source->id, $enrollment->fresh()->curso_id);
        $this->assertSame('pagada', $enrollment->fresh()->estado);
        $this->assertSeats($source);
        $this->assertSeats($target);
        // The same editor may reactivate: no separate reactivation permission exists.
        $this->actingAs(User::whereHas('roles', fn ($query) => $query->where('name', 'admin'))->firstOrFail())
            ->panelMatriculas('POST', $enrollment->id.'/anular', ['motivo' => 'Anulación para reactivar'])->assertOk();
        $this->actingAs($editor)->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'))->assertOk();
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    public function test_creation_permission_does_not_grant_edit_annul_delete_or_restore(): void
    {
        [, $course, $enrollment] = $this->enrollment();
        $this->adminUser();
        $secretary = User::factory()->create();
        $secretary->assignRole('secretaria');
        $this->actingAs($secretary)->panelMatriculas('PUT', (string) $enrollment->id, [])->assertForbidden();
        $this->panelMatriculas('POST', $enrollment->id.'/anular', ['motivo' => 'Sin permiso'])->assertForbidden();
        $this->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Sin permiso'])->assertForbidden();
        $enrollment->delete();
        $course->increment('cupos_disponibles');
        $this->panelMatriculas('POST', $enrollment->id.'/restaurar')->assertForbidden();
        $this->assertSoftDeleted($enrollment);
        $this->assertSeats($course);
    }

    public static function blockedAcquisitions(): iterable
    {
        foreach ([false, true] as $restore) {
            foreach ([false, true] as $duplicate) {
                yield 'restore='.(int) $restore.'/duplicate='.(int) $duplicate => [$restore, $duplicate];
            }
        }
    }

    #[DataProvider('blockedAcquisitions')]
    public function test_reactivation_and_restore_reject_duplicate_or_full_course(bool $restore, bool $duplicate): void
    {
        [$student, $course, $enrollment] = $this->enrollment($restore ? 'pagada' : 'anulada');
        $this->actingAs($this->adminUser());
        if ($restore) {
            $this->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Prueba de restauración'])->assertOk();
        }
        $other = $duplicate ? $student : Estudiante::create(['dni' => '71000002', 'nombres' => 'Luis', 'apellidos' => 'Prueba', 'estado' => 'activo']);
        $course->refresh()->update(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        // Una matrícula histórica (sin convocatoria) ocupa el último cupo del curso: las altas nuevas ya no descuentan del
        // curso, pero reactivar o restaurar una histórica sí, y eso es lo que se prueba aquí.
        $this->historicalOccupant($other, $course);
        $response = $restore
            ? $this->panelMatriculas('POST', $enrollment->id.'/restaurar')
            : $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $course, 'pendiente'));
        $response->assertUnprocessable()->assertJsonValidationErrors($duplicate ? 'estudiante_id' : 'curso_id');
        $this->assertSame($restore ? 'pagada' : 'anulada', Matricula::withTrashed()->findOrFail($enrollment->id)->estado);
        $this->assertSame($restore, Matricula::withTrashed()->findOrFail($enrollment->id)->trashed());
        $this->assertSeats($course);
    }

    public static function lateConflicts(): iterable
    {
        yield 'transfer last seat' => [true, false];
        yield 'transfer duplicate' => [true, true];
        yield 'reactivate last seat' => [false, false];
        yield 'reactivate duplicate' => [false, true];
    }

    #[DataProvider('lateConflicts')]
    public function test_acquisition_rechecks_conflicts_after_validation(bool $transfer, bool $duplicate): void
    {
        [$student, $source, $enrollment] = $this->enrollment($transfer ? 'pendiente' : 'anulada');
        $target = $transfer ? $this->course('TARGET', 1) : $source;
        if (! $transfer) {
            $source->update(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        }
        $other = $duplicate ? $student : Estudiante::create(['dni' => '71000002', 'nombres' => 'Luis', 'apellidos' => 'Prueba', 'estado' => 'activo']);
        $this->actingAs($this->adminUser());
        $this->app->afterResolving(UpdateMatriculaRequest::class, function () use ($other, $target): void {
            Matricula::create($this->data($other, $target, 'pendiente'));
            $target->decrement('cupos_disponibles');
        });
        $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'))
            ->assertUnprocessable()->assertJsonValidationErrors($duplicate ? 'estudiante_id' : 'curso_id');
        $this->assertSame($transfer ? 'pendiente' : 'anulada', $enrollment->fresh()->estado);
        $this->assertSame($source->id, $enrollment->fresh()->curso_id);
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    public function test_annul_releases_seat_once_even_with_deleted_parents(): void
    {
        [$student, $course, $enrollment] = $this->enrollment('pagada');
        $student->delete();
        $course->delete();
        $this->actingAs($this->adminUser());
        for ($attempt = 0; $attempt < 2; $attempt++) {
            $this->panelMatriculas('POST', $enrollment->id.'/anular', ['motivo' => 'Anulación con padres eliminados'])->assertOk();
            $this->assertSame('anulada', $enrollment->fresh()->estado);
            $this->assertSeats($course);
        }
    }

    public function test_coordinator_can_restore_but_cannot_delete(): void
    {
        [, $course, $enrollment] = $this->enrollment('pagada');
        $this->actingAs($this->adminUser())->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Eliminación temporal'])->assertOk();
        $coordinator = User::factory()->create();
        $coordinator->assignRole('coordinador');
        $this->actingAs($coordinator)->panelMatriculas('POST', $enrollment->id.'/restaurar')->assertOk();
        $this->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Sin permiso'])->assertForbidden();
        $this->assertSame('pagada', $enrollment->fresh()->estado);
        $this->assertSeats($course);
    }

    public static function acquisitionEligibility(): iterable
    {
        foreach (self::parentConditions() as $name => $condition) {
            foreach (['transfer', 'reactivate', 'create'] as $operation) {
                yield "$operation / $name" => [$operation, ...$condition];
            }
        }
    }

    #[DataProvider('acquisitionEligibility')]
    public function test_each_acquisition_checks_eligibility_without_partial_writes(string $operation, string $studentState, string $courseState, ?string $deleted): void
    {
        [$student, $source, $enrollment] = $this->enrollment('anulada');
        $target = $operation === 'reactivate' ? $source : $this->course('TARGET');
        if ($operation === 'transfer') {
            $enrollment->update(['estado' => 'pendiente']);
            $source->decrement('cupos_disponibles');
        }
        $student->update(['estado' => $studentState]);
        $target->update(['estado' => $courseState]);
        if ($deleted !== null) {
            ($deleted === 'student' ? $student : $target)->delete();
        }
        $before = DB::table('matriculas')->where('id', $enrollment->id)->first();
        $convocatoria = $operation === 'create' ? $this->convocatoriaPara($target, 2) : null;
        $sourceSeats = $source->fresh()->cupos_disponibles;
        $targetSeats = $target->fresh()->cupos_disponibles;
        $this->actingAs($this->adminUser());
        $response = $operation === 'create'
            ? $this->panelMatriculas('POST', '', $this->data($student, $target, 'pendiente') + ['convocatoria' => $convocatoria->identificador])
            : $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'));
        if ($studentState === 'activo' && $courseState === 'activo' && $deleted === null) {
            $operation === 'create' ? $response->assertCreated() : $response->assertOk();
        } else {
            $response->assertUnprocessable();
            $this->assertEquals($before, DB::table('matriculas')->where('id', $enrollment->id)->first());
            $this->assertSame($sourceSeats, $source->fresh()->cupos_disponibles);
            $this->assertSame($targetSeats, $target->fresh()->cupos_disponibles);
            if ($convocatoria !== null) {
                $this->assertSame(2, $convocatoria->fresh()->cupos_disponibles);
            }
        }
        $this->assertSeats($source);
        $this->assertSeats($target);
        $this->assertSame($deleted === 'student', $student->fresh()->trashed());
        $this->assertSame($deleted === 'course', $target->fresh()->trashed());
        Http::assertNothingSent();
    }

    public static function historicalEdits(): iterable
    {
        foreach (['pendiente', 'pagada', 'anulada'] as $state) {
            foreach (['inactivo', 'archivado'] as $courseState) {
                yield "$state / $courseState" => [$state, $courseState];
            }
        }
    }

    #[DataProvider('historicalEdits')]
    public function test_historical_corrections_with_inactive_parents_keep_occupation(string $state, string $courseState): void
    {
        [$student, $course, $enrollment] = $this->enrollment($state);
        $student->update(['estado' => 'inactivo']);
        $course->update(['estado' => $courseState, 'cupos_maximos' => $state === 'anulada' ? 0 : 1, 'cupos_disponibles' => 0]);
        $data = $this->data($student, $course, $state);
        $data['observaciones'] = 'Corrección histórica';
        $this->actingAs($this->adminUser())->panelMatriculas('PUT', (string) $enrollment->id, $data)->assertOk();
        $this->assertSame('Corrección histórica', $enrollment->fresh()->observaciones);
        $this->assertSame(0, $course->fresh()->cupos_disponibles);
        $this->assertSeats($course);
    }

    public static function lateEligibilityChanges(): iterable
    {
        foreach (['transfer', 'reactivate'] as $operation) {
            foreach (['student inactive', 'student deleted', 'course inactive', 'course archived', 'course deleted'] as $change) {
                yield "$operation / $change" => [$operation, $change];
            }
        }
    }

    #[DataProvider('lateEligibilityChanges')]
    public function test_eligibility_is_rechecked_after_request_validation(string $operation, string $change): void
    {
        [$student, $source, $enrollment] = $this->enrollment($operation === 'transfer' ? 'pendiente' : 'anulada');
        $target = $operation === 'transfer' ? $this->course('TARGET') : $source;
        $this->actingAs($this->adminUser());
        $before = DB::table('matriculas')->where('id', $enrollment->id)->first();
        $this->app->afterResolving(UpdateMatriculaRequest::class, function () use ($student, $target, $change): void {
            match ($change) {
                'student inactive' => $student->update(['estado' => 'inactivo']),
                'student deleted' => $student->delete(),
                'course inactive' => $target->update(['estado' => 'inactivo']),
                'course archived' => $target->update(['estado' => 'archivado']),
                'course deleted' => $target->delete(),
            };
        });
        $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'))
            ->assertUnprocessable()->assertJsonValidationErrors(str_starts_with($change, 'student') ? 'estudiante_id' : 'curso_id');
        $this->assertEquals($before, DB::table('matriculas')->where('id', $enrollment->id)->first());
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    public function test_restoring_annulled_history_with_deleted_parents_and_duplicate_needs_no_seat(): void
    {
        [$student, $course, $enrollment] = $this->enrollment('anulada');
        $course->update(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        $this->actingAs($this->adminUser())->panelMatriculas('DELETE', (string) $enrollment->id, ['motivo' => 'Eliminar historial'])->assertOk();
        $convocatoria = $this->convocatoriaPara($course, 1);
        $this->panelMatriculas('POST', '', $this->data($student, $course, 'pendiente') + ['convocatoria' => $convocatoria->identificador])->assertCreated();
        $student->delete();
        $course->delete();
        $notifications = DB::table('matricula_notifications')->count();
        $courseSeats = $course->fresh()->cupos_disponibles;
        $this->panelMatriculas('POST', $enrollment->id.'/restaurar')->assertOk();
        $this->assertNotSoftDeleted($enrollment);
        $this->assertSame('anulada', $enrollment->fresh()->estado);
        $this->assertSoftDeleted($student);
        $this->assertSoftDeleted($course);
        $this->assertSame($courseSeats, $course->fresh()->cupos_disponibles);
        $this->assertSame(0, $convocatoria->fresh()->cupos_disponibles);
        $this->assertSeats($course);
        $this->assertDatabaseCount('matricula_notifications', $notifications);
        Http::assertNothingSent();
    }

    public function test_annulled_history_can_still_be_created_in_a_full_course_with_a_current_enrollment(): void
    {
        [$student, $course] = $this->enrollment('pagada');
        $course->update(['cupos_maximos' => 1, 'cupos_disponibles' => 0]);
        $agotada = $this->convocatoriaPara($course, 0, maximo: 1);
        $this->actingAs($this->adminUser())->panelMatriculas('POST', '', $this->data($student, $course, 'anulada') + ['convocatoria' => $agotada->identificador])->assertCreated();
        $this->assertSame(1, Matricula::where('estado', 'anulada')->count());
        $this->assertSame(0, $course->fresh()->cupos_disponibles);
        $this->assertSame(0, $agotada->fresh()->cupos_disponibles);
        $this->assertSeats($course);
    }

    public function test_changed_relations_during_lock_discovery_reject_without_partial_writes(): void
    {
        [$student, $source, $enrollment] = $this->enrollment('pendiente');
        $target = $this->course('TARGET');
        $this->actingAs($this->adminUser());
        $before = DB::table('matriculas')->where('id', $enrollment->id)->first();
        $changed = false;
        // One connection, deterministic interleaving only; not PostgreSQL concurrency.
        $this->app->afterResolving(UpdateMatriculaRequest::class, function () use ($source, $target, $enrollment, &$changed): void {
            DB::listen(function ($query) use ($source, $target, $enrollment, &$changed): void {
                if (! $changed && DB::transactionLevel() > 0 && str_contains($query->sql, 'select * from "matriculas"')) {
                    $changed = true;
                    $source->increment('cupos_disponibles');
                    $target->decrement('cupos_disponibles');
                    Matricula::whereKey($enrollment->id)->update(['curso_id' => $target->id]);
                }
            });
        });
        $this->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $source, 'pendiente'))
            ->assertUnprocessable()->assertJsonValidationErrors('curso_id');
        $this->assertTrue($changed);
        $this->assertEquals($before, DB::table('matriculas')->where('id', $enrollment->id)->first());
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    public static function historicalTransfers(): iterable
    {
        yield 'annulled history' => ['anulada'];
        yield 'transfer and annul' => ['pagada'];
    }

    #[DataProvider('historicalTransfers')]
    public function test_transfer_without_destination_occupation_keeps_historical_contract(string $state): void
    {
        [$student, $source, $enrollment] = $this->enrollment($state);
        $target = $this->course('TARGET', 0);
        $student->update(['estado' => 'inactivo']);
        $target->update(['estado' => 'archivado']);
        $this->actingAs($this->adminUser())->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'anulada') + ['motivo' => 'Anulación histórica'])->assertOk();
        $this->assertSame('anulada', $enrollment->fresh()->estado);
        $this->assertSame($target->id, $enrollment->fresh()->curso_id);
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    public static function historicalSources(): iterable
    {
        yield 'inactive' => ['inactivo'];
        yield 'archived' => ['archivado'];
        yield 'deleted' => ['deleted'];
    }

    #[DataProvider('historicalSources')]
    public function test_transfer_can_release_occupation_from_an_unavailable_source(string $condition): void
    {
        [$student, $source, $enrollment] = $this->enrollment('pendiente');
        $target = $this->course('TARGET');
        if ($condition === 'deleted') {
            $source->delete();
        } else {
            $source->update(['estado' => $condition]);
        }
        $this->actingAs($this->adminUser())->panelMatriculas('PUT', (string) $enrollment->id, $this->data($student, $target, 'pendiente'))->assertOk();
        $this->assertSame($target->id, $enrollment->fresh()->curso_id);
        $this->assertSame($condition === 'deleted', $source->fresh()->trashed());
        $this->assertSeats($source);
        $this->assertSeats($target);
    }

    private function enrollment(string $state = 'pendiente'): array
    {
        $student = Estudiante::create(['dni' => '71000001', 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);
        $course = $this->course('SOURCE');
        $enrollment = Matricula::create($this->data($student, $course, $state));
        if ($state !== 'anulada') {
            $course->decrement('cupos_disponibles');
        }

        return [$student, $course, $enrollment];
    }

    private function course(string $code, int $capacity = 2): Curso
    {
        return Curso::create([
            'codigo' => $code, 'nombre' => 'Curso ficticio', 'descripcion' => 'Prueba', 'categoria' => 'tecnologia',
            'duracion_horas' => 20, 'precio' => 100, 'modalidad' => 'virtual', 'horario' => 'Prueba',
            'cupos_maximos' => $capacity, 'cupos_disponibles' => $capacity, 'estado' => 'activo',
        ]);
    }

    private function data(Estudiante $student, Curso $course, string $state): array
    {
        return ['estudiante_id' => $student->id, 'curso_id' => $course->id, 'fecha_matricula' => '2026-10-28', 'estado' => $state];
    }

    /** Matrícula histórica vigente, sin convocatoria, que ocupa un cupo del curso (como las anteriores al 03/12/2026). */
    private function historicalOccupant(Estudiante $student, Curso $course): Matricula
    {
        $enrollment = Matricula::create($this->data($student, $course, 'pendiente'));
        $course->decrement('cupos_disponibles');

        return $enrollment;
    }

    /** El cupo del curso solo lo ocupan las matrículas vigentes sin convocatoria; las demás ocupan el de su convocatoria. */
    private function assertSeats(Curso $course): void
    {
        $course->refresh();
        $occupied = Matricula::where('curso_id', $course->id)->where('estado', '!=', 'anulada')->whereNull('convocatoria_id')->count();
        $this->assertSame($course->cupos_maximos - $occupied, $course->cupos_disponibles);
    }
}
