import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Política de privacidad" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Política de privacidad" updated="22 de diciembre de 2026">
      {({ name, email }) => (
        <>
          <p>
            En {name} nos tomamos en serio tus datos. Aquí explicamos qué datos tratamos, para qué, con quién los compartimos y
            cómo puedes ejercer tus derechos.
          </p>

          <h2>Quién es responsable</h2>
          <p>
            {name} es una plataforma que permite a negocios (barberías, clínicas, estudios…) recibir reservas. Hay dos papeles:
          </p>
          <ul>
            <li>
              <strong>Tu cuenta en {name}</strong> (nombre, correo, contraseña): el responsable es {name}.
            </li>
            <li>
              <strong>Tus citas con un negocio</strong> (servicio, fecha, notas, historial): el responsable es ese negocio, que
              las usa para atenderte. {name} las trata por encargo del negocio.
            </li>
          </ul>
          <p>
            Contacto: <a className="text-primary hover:underline" href={`mailto:${email}`}>{email}</a>
          </p>

          <h2>Qué datos tratamos</h2>
          <ul>
            <li>Datos de cuenta: nombre, correo, teléfono (opcional), foto (opcional) y contraseña cifrada.</li>
            <li>Datos de reserva: negocio, servicio, profesional, fecha y hora, precio, notas que escribas y cambios de estado.</li>
            <li>Si reservas sin cuenta: nombre, teléfono y, si lo das, correo.</li>
            <li>Opiniones que publiques: puntuación, comentario, tu nombre y la inicial de tu apellido.</li>
            <li>Datos técnicos mínimos: la cookie de sesión y, por seguridad, la IP de los intentos de inicio de sesión.</li>
          </ul>

          <h2>Para qué los usamos</h2>
          <ul>
            <li>Gestionar tus reservas y enviarte confirmaciones, recordatorios y avisos de cambios.</li>
            <li>Que el negocio pueda atenderte y contactarte sobre tu cita.</li>
            <li>Mantener la seguridad de la plataforma y prevenir abusos.</li>
          </ul>
          <p>No vendemos tus datos ni los usamos para publicidad. No usamos cookies de seguimiento.</p>

          <h2>Con quién los compartimos</h2>
          <ul>
            <li>Con el negocio en el que reservas, solo lo necesario para tu cita.</li>
            <li>
              Con proveedores que nos prestan servicio: alojamiento y base de datos (Railway) y envío de correos (Resend). Solo
              tratan los datos para prestarnos ese servicio.
            </li>
            <li>Con autoridades, cuando la ley nos obligue.</li>
          </ul>

          <h2>Cuánto tiempo los guardamos</h2>
          <p>
            Los datos de tu cuenta, mientras la tengas. Si la eliminas, borramos tu cuenta y tu perfil; los negocios conservan el
            registro de las citas que tuviste con ellos mientras lo necesiten para su actividad u obligaciones legales.
          </p>

          <h2>Tus derechos</h2>
          <p>
            Puedes acceder a tus datos, corregirlos, pedir que los borremos, oponerte a su uso o pedir una copia. Puedes cambiar tu
            perfil y <Link className="text-primary hover:underline" href="/account/settings">eliminar tu cuenta</Link> desde los
            ajustes de tu cuenta. Para lo demás, o si reservaste sin cuenta, escríbenos a{" "}
            <a className="text-primary hover:underline" href={`mailto:${email}`}>{email}</a> o al negocio correspondiente.
            También puedes acudir a la autoridad de protección de datos de tu país.
          </p>

          <h2>Menores</h2>
          <p>Para crear una cuenta debes tener la edad mínima que exija la ley de tu país. Un adulto puede reservar para un menor.</p>

          <h2>Cambios</h2>
          <p>Si cambiamos esta política de forma importante, lo avisaremos en la plataforma o por correo.</p>
        </>
      )}
    </LegalPage>
  );
}
