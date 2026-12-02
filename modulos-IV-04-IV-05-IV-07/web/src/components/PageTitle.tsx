interface PageTitleProps {
  title: string;
  description?: string;
}

// Unifica la presentación de los títulos y descripciones de las páginas.
export function PageTitle({ title, description }: PageTitleProps) {
  return (
    <div className="page-title">
      <h1>{title}</h1>

      {description && <p>{description}</p>}
    </div>
  );
}