import { describe, expect, it } from 'vitest';
import { rutas } from '@/lib/panel/rutas';
import { esquemaAprobar, esquemaEdicionSolicitud, esquemaMotivoAprobacion, esquemaSolicitud, nulo } from '../esquemas';
import { rutaDeReferencia } from '../referencia';

describe('rutaDeReferencia', () => {
  it('reconoce matrículas, estudiantes, DNI y convocatorias', () => {
    expect(rutaDeReferencia('MAT-12')).toBe(rutas.matriculas.detalle('12'));
    expect(rutaDeReferencia(' est#3 ')).toBe(rutas.estudiantes.ficha('3'));
    expect(rutaDeReferencia('70000001')).toBe(rutas.estudiantes.listado({ busqueda: '70000001' }));
    expect(rutaDeReferencia('CNV-2026-0001')).toBe(rutas.convocatorias.listado({ busqueda: 'CNV-2026-0001' }));
  });

  it('una referencia libre no enlaza', () => {
    expect(rutaDeReferencia('Factura 123')).toBeNull();
  });
});

describe('esquemas de aprobaciones', () => {
  it('la solicitud exige título de 3 caracteres y acepta opcionales vacíos', () => {
    expect(esquemaSolicitud.safeParse({ titulo: 'Ab', tipo: 'compra', descripcion: '', referencia: '' }).success).toBe(false);
    expect(esquemaSolicitud.safeParse({ titulo: 'Compra de tóner', tipo: 'compra', descripcion: '', referencia: '' }).success).toBe(true);
  });

  it('la edición no lleva tipo y valida el comentario', () => {
    const r = esquemaEdicionSolicitud.safeParse({ titulo: 'Compra', descripcion: '', referencia: '', comentario: 'x'.repeat(2001) });
    expect(r.success).toBe(false);
  });

  it('aprobar admite comentario vacío; rechazar exige motivo', () => {
    expect(esquemaAprobar.safeParse({ comentario: '' }).success).toBe(true);
    expect(esquemaMotivoAprobacion.safeParse({ motivo: ' no ' }).success).toBe(false);
    expect(esquemaMotivoAprobacion.safeParse({ motivo: 'Fuera de presupuesto' }).success).toBe(true);
  });

  it('nulo convierte vacío en null y recorta', () => {
    expect(nulo('   ')).toBeNull();
    expect(nulo(' MAT-1 ')).toBe('MAT-1');
  });
});
