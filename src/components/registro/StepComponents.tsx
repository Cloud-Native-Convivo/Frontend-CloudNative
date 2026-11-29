import { Field } from "./FormFields";
import { esDeCasas, inputClass, type StepUnitForm, type StepErrors } from "./types";

type OnCampoChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;

/**
 * Torre, piso y número según el tipo del condominio (Ley 21.442): un condominio
 * de casas (tipo B) solo pide el número. Texto libre: el residente no puede listar
 * las unidades reales; ms-condominios rechaza con 422 una unidad que no existe.
 */
export function CamposUnidad({
  form,
  errors,
  onChange,
}: {
  form: StepUnitForm;
  errors: StepErrors;
  onChange: OnCampoChange;
}) {
  const casas = esDeCasas(form.condominioTipo);
  const etiquetaNumero = casas ? "Número de casa o sitio" : "Número de unidad";
  return (
    <>
      {!casas && (
        <>
          <Field label="Torre (opcional)" id="torre" error={errors.torre}>
            <input
              id="torre"
              name="torre"
              type="text"
              value={form.torre}
              onChange={onChange}
              placeholder="Ej: B (vacío si hay una sola)"
              aria-label="Torre (opcional)"
              aria-invalid={!!errors.torre}
              aria-describedby={errors.torre ? "torre-error" : undefined}
              className={inputClass(errors.torre)}
            />
          </Field>
          <Field label="Piso" id="piso" error={errors.piso}>
            <input
              id="piso"
              name="piso"
              type="text"
              inputMode="numeric"
              value={form.piso}
              onChange={onChange}
              placeholder="Ej: 5"
              aria-label="Piso"
              aria-invalid={!!errors.piso}
              aria-describedby={errors.piso ? "piso-error" : undefined}
              className={inputClass(errors.piso)}
            />
          </Field>
        </>
      )}
      <Field label={etiquetaNumero} id="numero" error={errors.numero}>
        <input
          id="numero"
          name="numero"
          type="text"
          value={form.numero}
          onChange={onChange}
          placeholder={casas ? "Ej: 24" : "Ej: 1204"}
          aria-label={etiquetaNumero}
          aria-invalid={!!errors.numero}
          aria-describedby={errors.numero ? "numero-error" : undefined}
          className={inputClass(errors.numero)}
        />
      </Field>
    </>
  );
}
