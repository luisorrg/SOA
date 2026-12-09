
import { useState, type FormEvent } from 'react';
import { login } from '../../services/auth.service';
import type { AuthUser } from '../../services/auth.service';
import {
  ChefHat,
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
  ArrowRight
} from 'lucide-react';
import './login.css';

type LoginProps = {
  onAuthenticated: (user: AuthUser) => void;
};

function Login({ onAuthenticated }: LoginProps) {
  const [identificador, setIdentificador] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const user = await login(identificador.trim(), password);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible iniciar sesión.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="login-brand-content">
          <div className="login-logo">
            <ChefHat size={34} strokeWidth={1.6} />
          </div>

          <span className="login-overline">
            SISTEMA DE OPERACIÓN Y ADMINISTRACIÓN
          </span>

          <h1>
            Cocina con orden.
            <br />
            Administra con inteligencia.
          </h1>

          <p>
            Una plataforma integral para gestionar los procesos,
            recursos y operaciones de tu cocina.
          </p>

          <div className="login-decoration">
            <ChefHat size={155} strokeWidth={0.8} />
          </div>
        </div>

        <span className="login-brand-footer">
          SOA · GESTIÓN DE COCINA
        </span>
      </section>

      <section className="login-form-section">
        <div className="login-card">
          <div className="login-mobile-logo">
            <ChefHat size={30} />
            <span>SOA</span>
          </div>

          <span className="login-welcome">
            BIENVENIDO DE NUEVO
          </span>

          <h2>Iniciar sesión</h2>

          <p className="login-description">
            Ingresa tus credenciales para acceder al sistema.
          </p>

          <form onSubmit={handleSubmit}>
            <label className="login-label">
              Usuario o correo electrónico
            </label>

            <div className="login-input-wrapper">
              <UserRound size={19} />
              <input
                type="text"
                placeholder="Ingresa tu usuario o correo"
                value={identificador}
                onChange={(e) => setIdentificador(e.target.value)}
                autoComplete="username"
                required
              />
            </div>

            <label className="login-label password-label">
              Contraseña
            </label>

            <div className="login-input-wrapper">
              <LockKeyhole size={19} />
              <input
                type={mostrarPassword ? 'text' : 'password'}
                placeholder="Ingresa tu contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="login-eye"
                onClick={() => setMostrarPassword(!mostrarPassword)}
                aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {mostrarPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>

            {error && <div className="login-error" role="alert">{error}</div>}

            <button type="submit" className="login-submit" disabled={cargando}>
              <span>{cargando ? 'Verificando acceso...' : 'Iniciar sesión'}</span>
              {!cargando && <ArrowRight size={19} />}
            </button>
          </form>

          <div className="login-divider">
            <span />
            <ChefHat size={17} />
            <span />
          </div>

          <p className="login-security">
            <LockKeyhole size={14} />
            Acceso seguro para personal autorizado
          </p>
        </div>

        <footer className="login-footer">
          © 2026 SOA · Sistema de Operación y Administración
        </footer>
      </section>
    </main>
  );
}

export default Login;
