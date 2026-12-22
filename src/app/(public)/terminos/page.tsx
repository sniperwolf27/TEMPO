import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Términos de uso" };

export default function TermsPage() {
  return (
    <LegalPage title="Términos de uso" updated="22 de diciembre de 2026">
      {({ name, email }) => (
        <>
          <p>
            Estos términos regulan el uso de {name}. Al crear una cuenta o hacer una reserva los aceptas. Léelos junto con nuestra{" "}
            <Link className="text-primary hover:underline" href="/privacidad">política de privacidad</Link>.
          </p>

          <h2>Qué es {name}</h2>
          <p>
            {name} es una herramienta para que los negocios publiquen sus servicios y horarios, y para que sus clientes reserven
            citas. {name} no presta los servicios reservados: cada cita es un acuerdo entre el cliente y el negocio.
          </p>

          <h2>Reservas</h2>
          <ul>
            <li>Al reservar te comprometes a acudir o a cancelar con la antelación que indique el negocio.</li>
            <li>Los precios los fija el negocio y, salvo que se indique otra cosa, se pagan en el negocio.</li>
            <li>
              Si marcas tu reserva como <strong>flexible</strong>, aceptas que el negocio pueda moverla a otra hora o profesional;
              te avisaremos del cambio.
            </li>
            <li>El negocio puede confirmar, cambiar o cancelar citas según sus políticas, y responde de la atención que presta.</li>
          </ul>

          <h2>Cuentas</h2>
          <ul>
            <li>Debes dar datos reales y mantener tu contraseña en secreto. Eres responsable de lo que se haga con tu cuenta.</li>
            <li>Puedes eliminar tu cuenta cuando quieras desde sus ajustes.</li>
            <li>Podemos suspender cuentas o negocios que incumplan estos términos o la ley.</li>
          </ul>

          <h2>Negocios</h2>
          <ul>
            <li>El negocio garantiza que la información que publica (servicios, precios, horarios, fotos) es veraz y que tiene derecho a usarla.</li>
            <li>El negocio es responsable de los datos de sus clientes que gestiona en {name} y de usarlos conforme a la ley.</li>
            <li>Las opiniones son de los clientes; el negocio no puede borrarlas, pero puede pedirnos revisar las que sean abusivas.</li>
          </ul>

          <h2>Uso aceptable</h2>
          <p>
            No uses {name} para reservas falsas, spam, suplantar a otras personas, publicar contenido ilegal u ofensivo, ni para
            intentar acceder a datos que no te corresponden.
          </p>

          <h2>Disponibilidad y responsabilidad</h2>
          <p>
            Trabajamos para que {name} funcione siempre, pero puede haber interrupciones. En la medida que permita la ley, {name}{" "}
            no responde de los servicios que prestan los negocios ni de daños indirectos derivados del uso de la plataforma.
          </p>

          <h2>Cambios y contacto</h2>
          <p>
            Podemos actualizar estos términos; si el cambio es importante, lo avisaremos. Para cualquier duda escríbenos a{" "}
            <a className="text-primary hover:underline" href={`mailto:${email}`}>{email}</a>.
          </p>
        </>
      )}
    </LegalPage>
  );
}
