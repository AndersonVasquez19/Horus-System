interface GraficoBarrasProps {
  titulo: string;
  datos: readonly { etiqueta: string; total: number }[];
  /** Encabezado de la primera columna de la tabla accesible. */
  columna?: string;
  /** Resalta la última barra (el periodo en curso). */
  resaltarUltima?: boolean;
}

/**
 * Barras verticales sin dependencias. El dibujo es decorativo (`aria-hidden`): la misma información va como tabla para
 * lectores de pantalla. Un cero no se dibuja como barra mínima (parecería un dato): queda la cifra y la base.
 */
export function GraficoBarras({ titulo, datos, columna = 'Mes', resaltarUltima = false }: GraficoBarrasProps) {
  const maximo = Math.max(1, ...datos.map((d) => d.total));
  return (
    <figure>
      <figcaption className="sr-only">{titulo}</figcaption>
      <div className="flex h-44 items-end gap-2 border-b border-border sm:gap-3" aria-hidden="true">
        {datos.map((d, i) => {
          const actual = resaltarUltima && i === datos.length - 1;
          return (
            <div key={d.etiqueta} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <span className="text-xs font-medium text-foreground tabular">{d.total}</span>
              {d.total > 0 ? (
                <div
                  className={`w-full max-w-10 rounded-t-sm ${actual ? 'bg-primary' : 'bg-primary/35'}`}
                  style={{ height: `${Math.max(4, (d.total / maximo) * 100)}%` }}
                />
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 sm:gap-3" aria-hidden="true">
        {datos.map((d) => (
          <span key={d.etiqueta} className="flex-1 text-center text-xs text-muted-foreground">
            {d.etiqueta}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">{columna}</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {datos.map((d) => (
            <tr key={d.etiqueta}>
              <td>{d.etiqueta}</td>
              <td>{d.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
