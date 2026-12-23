import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import api from '../api/client';

const inputClassName = 'mt-1.5 w-full rounded-2xl border border-blue-100 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100';

const Contact = () => {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState(null);
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSending(true);
    setStatus(null);
    try {
      const { data } = await api.post('/api/contact', form);
      setStatus({ type: 'success', text: data.message || 'Your message has been sent.' });
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (error) {
      setStatus({
        type: 'error',
        text: error.response?.data?.message || 'The contact form could not send your message. Please try again or email our support team.',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-5rem)] bg-gradient-to-br from-white via-blue-50 to-white px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-sky-700 hover:text-sky-800">
          <ArrowLeft size={17} /> Back to ParkBandhu
        </Link>
        <section className="mt-4 rounded-[2rem] border border-blue-100 bg-white p-5 shadow-sm sm:p-9">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700"><Mail size={22} /></span>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[.18em] text-sky-700">We’re here to help</p>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-park-navy sm:text-4xl">Contact ParkBandhu</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">Send our team a message about your account, a parking space, or a booking. We’ll reply to the email address you provide.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label htmlFor="contact-name" className="text-sm font-bold text-slate-700">Your name
                <input id="contact-name" name="name" autoComplete="name" required maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className={inputClassName} />
              </label>
              <label htmlFor="contact-email" className="text-sm font-bold text-slate-700">Email address
                <input id="contact-email" name="email" type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className={inputClassName} />
              </label>
            </div>
            <label htmlFor="contact-subject" className="block text-sm font-bold text-slate-700">Subject
              <input id="contact-subject" name="subject" required maxLength={150} value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} className={inputClassName} />
            </label>
            <label htmlFor="contact-message" className="block text-sm font-bold text-slate-700">Message
              <textarea id="contact-message" name="message" required maxLength={5000} rows={6} value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} className={`${inputClassName} resize-y`} />
              <span className="mt-1 block text-right text-xs font-normal text-slate-500">{form.message.length}/5000</span>
            </label>
            {status && <p role={status.type === 'error' ? 'alert' : 'status'} className={`rounded-2xl px-4 py-3 text-sm ${status.type === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>{status.text}</p>}
            <button type="submit" disabled={isSending} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-park-blue px-6 py-3 font-extrabold text-white shadow-sm transition hover:bg-sky-500 disabled:cursor-wait disabled:opacity-60 sm:w-auto">
              <Send size={17} /> {isSending ? 'Sending…' : 'Send message'}
            </button>
          </form>

          <p className="mt-7 border-t border-blue-50 pt-5 text-sm text-slate-600">
            Prefer email? <a href="mailto:parkbandhu@gmail.com?subject=ParkBandhu%20support" className="font-bold text-sky-700 underline decoration-sky-200 underline-offset-4">parkbandhu@gmail.com</a>
          </p>
        </section>
      </div>
    </main>
  );
};

export default Contact;
