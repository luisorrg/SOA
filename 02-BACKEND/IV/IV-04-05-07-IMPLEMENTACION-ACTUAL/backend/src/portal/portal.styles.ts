/**
 * Estilos del portal público de integración.
 * Se mantienen independientes de la estructura HTML.
 */
export const portalStyles = `
  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    background: #f5f7f6;
    color: #182521;
    font: 1rem/1.55 system-ui;
  }

  main,
  header div {
    max-width: 65rem;
    margin: auto;
    padding: 1.25rem 5vw;
  }

  header {
    background: #124d40;
    color: white;
  }

  h1 {
    font-size: clamp(2rem, 5vw, 3.1rem);
    line-height: 1.1;
    margin: 0.8em 0 0.3em;
  }

  p {
    max-width: 58ch;
  }

  a {
    color: #124d40;
    font-weight: 650;
  }

  /* Mantiene visible el foco durante la navegación por teclado. */
  a:focus-visible {
    outline: 3px solid #cc922d;
    outline-offset: 4px;
  }

  .btn {
    display: inline-block;
    padding: 0.7em 1.2em;
    background: #176b58;
    color: white;
    border-radius: 5px;
    text-decoration: none;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1.5rem;
    margin: 1.5em 0 3em;
  }

  section {
    padding: 1em 1.3em;
    background: white;
    border-top: 1px solid #dce4e0;
  }

  section h2 {
    margin: 0;
    font-size: 1.1rem;
  }

  section p {
    margin: 0.3em 0;
  }
`;