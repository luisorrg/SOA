interface MoneyProps {
  value: string;
}

// Formatea importes monetarios sin realizar conversiones a punto flotante.
export function Money({ value }: MoneyProps) {
  const [entero, fraccion = '00'] = value.split('.');

  if (!entero) {
    return <span className="money">—</span>;
  }

  const cantidad = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const importe = `$${cantidad}.${fraccion.padEnd(2, '0')}`;

  return <span className="money">{importe}</span>;
}