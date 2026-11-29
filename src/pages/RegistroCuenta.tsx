import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth";
import { rutaPrincipalPorRol } from "../auth/sesion";
import { iniciarLoginGoogle } from "../auth/iniciarLoginGoogle";

const PASOS = [
  {
    titulo: "Crea tu cuenta con Google",
    detalle: "Ingresas con tu cuenta de Google, sin crear una contraseña nueva.",
  },
  {
    titulo: "Indica tu condominio y unidad",
    detalle: "Después de ingresar eliges tu condominio y escribes tu unidad.",
  },
  {
    titulo: "La administración aprueba tu solicitud",
    detalle: "Hasta entonces no tendrás acceso a los servicios de tu comunidad.",
  },
];

export default function RegistroCuenta() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [conectando, setConectando] = useState(false);

  if (user) {
    const sinAsignacion = user.role === "residente" && !user.condominioId;
    return (
      <Navigate
        to={sinAsignacion ? "/completar-registro" : rutaPrincipalPorRol(user.role)}
        replace
      />
    );
  }

  async function handleCrearCuenta() {
    setConectando(true);
    await iniciarLoginGoogle(navigate);
  }

  return (
    <div className="min-h-screen flex">
      {/* Brand panel */}
      <div className="hidden lg:flex flex-col justify-between w-105 shrink-0 bg-text p-12">
        <span className="text-primary font-display text-2xl">Convivo</span>
        <div>
          <h1 className="font-display text-white text-4xl leading-tight mb-4">
            Únete a tu
            <br />
            comunidad.
          </h1>
          <p className="text-white/60 text-base leading-relaxed">
            Crear tu cuenta toma 3 pasos. La administración aprueba tu solicitud.
          </p>
        </div>
        <ul className="space-y-3">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="flex gap-3 items-start">
              <div className="w-5 h-5 rounded-full bg-primary/25 text-primary text-xs font-bold flex items-center justify-center shrink-0 mt-1">
                {i + 1}
              </div>
              <span className="text-white/65 text-sm leading-snug">{p.titulo}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Action panel */}
      <div className="flex-1 flex items-center justify-center p-6 bg-white">
        <div className="w-full max-w-narrow">
          <div className="lg:hidden mb-6 text-center">
            <span className="text-primary font-display text-2xl">Convivo</span>
          </div>

          <h2 className="font-display text-text text-3xl mb-1">Crear cuenta</h2>
          <p className="text-muted text-sm mb-6">Registro de residente</p>

          <ol className="space-y-4 mb-8">
            {PASOS.map((p, i) => (
              <li key={p.titulo} className="flex gap-3 items-start">
                <div className="w-8 h-8 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {i + 1}
                </div>
                <div>
                  <p className="text-sm font-semibold text-text">{p.titulo}</p>
                  <p className="text-sm text-muted leading-snug">{p.detalle}</p>
                </div>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={handleCrearCuenta}
            disabled={conectando}
            aria-busy={conectando}
            className="btn btn-primary w-full"
          >
            {conectando ? "Conectando con Google…" : "Crear cuenta con Google"}
          </button>

          <p className="mt-6 text-center text-sm text-muted">
            ¿Ya tienes cuenta?{" "}
            <Link
              to="/login"
              className="text-primary font-semibold hover:text-accent transition-colors"
            >
              Ingresar
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
