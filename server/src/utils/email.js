import nodemailer from 'nodemailer';

// Sends a plain text email using Gmail SMTP credentials from .env
export async function sendEmail(to, subject, text) {
  if (!to) return;

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log(`sendEmail skipped (missing EMAIL_USER/EMAIL_PASS): to=${to}, subject=${subject}`);
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject,
      text,
    });
  } catch (error) {
    console.log('sendEmail error: ' + error.message);
  }
}
