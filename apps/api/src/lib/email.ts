import { Resend } from "resend";
import { env } from "../env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

/**
 * Send an account email. Resend reports failures in its result instead of throwing, so they
 * are logged here; callers must not surface them, since that would tell strangers which
 * addresses have an account.
 */
async function deliver(message: { to: string; subject: string; html: string; link: string }): Promise<void> {
  const { to, subject, html, link } = message;
  if (!resend) {
    if (env.NODE_ENV === "development") console.log(`[email] ${subject}: ${link}`);
    else console.error(`[email] "${subject}" not sent: RESEND_API_KEY is not set`);
    return;
  }
  try {
    const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to, subject, html });
    if (error) console.error(`[email] "${subject}" not sent: ${error.name}: ${error.message}`);
  } catch (err) {
    console.error(`[email] "${subject}" not sent:`, err);
  }
}

export async function sendPasswordResetEmail(
  email: string,
  token: string
): Promise<void> {
  const resetUrl = `${env.WEB_URL}/auth/reset-password?token=${token}`;

  await deliver({
    to: email,
    link: resetUrl,
    subject: "Reset your Versado password",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>Reset Your Password</h2>
        <p>You requested a password reset. Click the button below to set a new password:</p>
        <a href="${resetUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          Reset Password
        </a>
        <p style="color: #6b7280; font-size: 14px;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}

export async function sendVerificationEmail(
  email: string,
  token: string
): Promise<void> {
  const verifyUrl = `${env.WEB_URL}/auth/verify-email?token=${token}`;

  await deliver({
    to: email,
    link: verifyUrl,
    subject: "Verify your Versado email",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>Verify Your Email</h2>
        <p>Welcome to Versado! Please verify your email address:</p>
        <a href="${verifyUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          Verify Email
        </a>
        <p style="color: #6b7280; font-size: 14px;">This link expires in 24 hours.</p>
      </div>
    `,
  });
}

const ACCOUNT_DELETION_COPY = {
  en: {
    subject: "Confirm the deletion of your Versado account",
    heading: "Delete your Versado account",
    body: "Someone asked to delete the Versado account for this email address. To go ahead, open the link and confirm. Your learning progress, decks and account data will be permanently removed.",
    button: "Review and delete",
    note: "This link expires in 1 hour. If you didn't ask for this, ignore this email: nothing is deleted unless you confirm.",
  },
  pt: {
    subject: "Confirme a exclusão da sua conta Versado",
    heading: "Excluir sua conta Versado",
    body: "Alguém pediu a exclusão da conta Versado deste endereço de e-mail. Para continuar, abra o link e confirme. Seu progresso de aprendizagem, seus baralhos e os dados da conta serão removidos permanentemente.",
    button: "Revisar e excluir",
    note: "Este link expira em 1 hora. Se você não pediu isso, ignore este e-mail: nada é excluído sem a sua confirmação.",
  },
  es: {
    subject: "Confirma la eliminación de tu cuenta de Versado",
    heading: "Eliminar tu cuenta de Versado",
    body: "Alguien ha pedido eliminar la cuenta de Versado de esta dirección de correo. Para continuar, abre el enlace y confirma. Tu progreso de aprendizaje, tus mazos y los datos de tu cuenta se eliminarán de forma permanente.",
    button: "Revisar y eliminar",
    note: "Este enlace caduca en 1 hora. Si no lo has pedido tú, ignora este correo: no se elimina nada sin tu confirmación.",
  },
  fr: {
    subject: "Confirmez la suppression de votre compte Versado",
    heading: "Supprimer votre compte Versado",
    body: "Quelqu'un a demandé la suppression du compte Versado associé à cette adresse e-mail. Pour continuer, ouvrez le lien et confirmez. Votre progression, vos paquets et les données de votre compte seront définitivement supprimés.",
    button: "Vérifier et supprimer",
    note: "Ce lien expire dans 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : rien n'est supprimé sans votre confirmation.",
  },
  de: {
    subject: "Bestätige die Löschung deines Versado-Kontos",
    heading: "Dein Versado-Konto löschen",
    body: "Jemand möchte das Versado-Konto zu dieser E-Mail-Adresse löschen. Öffne den Link und bestätige, um fortzufahren. Dein Lernfortschritt, deine Stapel und deine Kontodaten werden endgültig entfernt.",
    button: "Prüfen und löschen",
    note: "Dieser Link läuft in 1 Stunde ab. Wenn du das nicht angefordert hast, ignoriere diese E-Mail: Ohne deine Bestätigung wird nichts gelöscht.",
  },
} as const;

export async function sendAccountDeletionEmail(
  email: string,
  token: string,
  language?: string
): Promise<void> {
  const copy =
    ACCOUNT_DELETION_COPY[language as keyof typeof ACCOUNT_DELETION_COPY] ??
    ACCOUNT_DELETION_COPY.en;
  // In the fragment, so the token never reaches a server or proxy log.
  const confirmUrl = `${env.WEB_URL}/delete-account#token=${token}`;

  await deliver({
    to: email,
    link: confirmUrl,
    subject: copy.subject,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>${copy.heading}</h2>
        <p>${copy.body}</p>
        <a href="${confirmUrl}" style="display: inline-block; background: #c92a2e; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          ${copy.button}
        </a>
        <p style="color: #6b7280; font-size: 14px;">${copy.note}</p>
      </div>
    `,
  });
}
