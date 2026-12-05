import { describe, expect, it } from 'vitest';
import { cn } from '../utils';

describe('cn', () => {
  it('conserva tamaño y color propios a la vez', () => {
    expect(cn('text-micro text-muted-foreground')).toBe('text-micro text-muted-foreground');
  });

  it('resuelve conflictos entre tokens propios', () => {
    expect(cn('rounded-control', 'rounded-card')).toBe('rounded-card');
    expect(cn('shadow-card', 'shadow-raised')).toBe('shadow-raised');
    expect(cn('text-micro', 'text-sm')).toBe('text-sm');
    expect(cn('bg-primary', 'bg-card')).toBe('bg-card');
  });
});
