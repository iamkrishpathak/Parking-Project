import { useCallback, useEffect, useState } from 'react';
import api from '../../api/client';

const AUDIENCE_OPTIONS = [
  {
    id: 'both',
    label: 'Both Hosts & Drivers',
    description: 'Sends tailored emails to each group (List Parking for Hosts, Hassle-Free Low-Cost Parking for Drivers).',
  },
  {
    id: 'host',
    label: 'All Hosts',
    description: 'Invite hosts to list their unused parking spaces and earn steady income.',
  },
  {
    id: 'driver',
    label: 'All Drivers',
    description: 'Invite drivers to book verified parking spots for hassle-free parking at lower costs.',
  },
];

const EmailCampaignPanel = () => {
  const [audience, setAudience] = useState('both');
  const [previewTab, setPreviewTab] = useState('host');
  const [counts, setCounts] = useState({ host: 0, driver: 0, total: 0 });
  const [previews, setPreviews] = useState({});
  const [subject, setSubject] = useState('');
  const [headline, setHeadline] = useState('');
  const [message, setMessage] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmingSend, setConfirmingSend] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [deliveryResult, setDeliveryResult] = useState(null);

  const loadPreview = useCallback(async (targetAudience, overrides = {}) => {
    setLoadingPreview(true);
    setError('');
    try {
      const payload = { audience: targetAudience };
      if (targetAudience !== 'both') {
        if (overrides.subject !== undefined) payload.subject = overrides.subject;
        if (overrides.headline !== undefined) payload.headline = overrides.headline;
        if (overrides.message !== undefined) payload.message = overrides.message;
      }
      const { data } = await api.post('/api/admin/campaigns/preview', payload);
      setCounts(data.counts || { host: 0, driver: 0, total: 0 });
      setPreviews(data.previews || {});

      if (targetAudience !== 'both' && data.previews?.[targetAudience]) {
        const active = data.previews[targetAudience];
        if (overrides.syncFields) {
          setSubject(active.defaults?.subject || active.subject || '');
          setHeadline(active.defaults?.headline || active.headline || '');
          setMessage(active.defaults?.message || active.message || '');
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load email campaign preview');
    } finally {
      setLoadingPreview(false);
    }
  }, []);

  useEffect(() => {
    setConfirmingSend(false);
    setDeliveryResult(null);
    setStatusMessage('');
    if (audience !== 'both') {
      setPreviewTab(audience);
    }
    loadPreview(audience, { syncFields: true });
  }, [audience, loadPreview]);

  const handleRefreshPreview = () => {
    loadPreview(audience, { subject, headline, message, syncFields: false });
  };

  const handleResetDefaults = () => {
    const defaults = previews?.[audience]?.defaults;
    if (defaults) {
      setSubject(defaults.subject || '');
      setHeadline(defaults.headline || '');
      setMessage(defaults.message || '');
      loadPreview(audience, {
        subject: defaults.subject,
        headline: defaults.headline,
        message: defaults.message,
        syncFields: false,
      });
    }
  };

  const handleSendTest = async () => {
    if (!testEmail.trim()) {
      setError('Enter a test email address first.');
      return;
    }
    setSending(true);
    setError('');
    setStatusMessage('');
    setDeliveryResult(null);
    try {
      const payload = { audience, testEmail: testEmail.trim() };
      if (audience !== 'both') {
        payload.subject = subject;
        payload.headline = headline;
        payload.message = message;
      }
      const { data } = await api.post('/api/admin/campaigns/send', payload);
      setStatusMessage(data.message || 'Test email sent');
      setDeliveryResult(data.results || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send test email');
    } finally {
      setSending(false);
    }
  };

  const handleSendCampaign = async () => {
    setSending(true);
    setConfirmingSend(false);
    setError('');
    setStatusMessage('');
    setDeliveryResult(null);
    try {
      const payload = { audience };
      if (audience !== 'both') {
        payload.subject = subject;
        payload.headline = headline;
        payload.message = message;
      }
      const { data } = await api.post('/api/admin/campaigns/send', payload);
      setStatusMessage(data.message || 'Campaign emails sent');
      setDeliveryResult(data.results || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send campaign emails');
    } finally {
      setSending(false);
    }
  };

  const selectedRecipientCount =
    audience === 'both' ? counts.total : audience === 'host' ? counts.host : counts.driver;

  const activePreviewKey = audience === 'both' ? previewTab : audience;
  const activePreview = previews[activePreviewKey];

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">Registered Hosts</p>
          <p className="mt-2 text-3xl font-black text-park-blue">{counts.host}</p>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">Registered Drivers</p>
          <p className="mt-2 text-3xl font-black text-park-navy">{counts.driver}</p>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">Selected Recipients</p>
          <p className="mt-2 text-3xl font-black text-emerald-600">{selectedRecipientCount}</p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-bold">{statusMessage}</p>
          {deliveryResult && (
            <div className="mt-2 flex flex-wrap gap-4 text-xs font-semibold">
              {Object.entries(deliveryResult).map(([role, stats]) => (
                <span key={role} className="rounded-full bg-white px-3 py-1 border border-emerald-200">
                  {role.toUpperCase()}: {stats.sent} sent / {stats.failed} failed (of {stats.total})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-6 rounded-[2rem] border border-blue-100 bg-white p-6 shadow-sm lg:col-span-5">
          <div>
            <h2 className="text-xl font-black text-park-navy">Compose Broadcast</h2>
            <p className="mt-1 text-sm text-slate-600">
              Send promotional emails to hosts and drivers from ParkBandhu.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-bold text-slate-700">Target Audience</label>
            <div className="space-y-2">
              {AUDIENCE_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setAudience(option.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    audience === option.id
                      ? 'border-park-blue bg-sky-50/70 ring-1 ring-park-blue'
                      : 'border-slate-200 hover:border-sky-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-bold text-park-navy">{option.label}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{option.description}</p>
                </button>
              ))}
            </div>
          </div>

          {audience === 'both' ? (
            <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 text-xs leading-relaxed text-slate-700">
              <p className="font-bold text-park-navy">Tailored Dual-Audience Mode</p>
              <p className="mt-1">
                Hosts will receive the <strong>List Your Parking Space</strong> email, and Drivers will receive the{' '}
                <strong>Hassle-Free Parking at Lower Costs</strong> email. Select a single audience above if you want to customize the copy.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-park-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">Headline</label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-park-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">Message</label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-park-blue focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRefreshPreview}
                  disabled={loadingPreview}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {loadingPreview ? 'Updating...' : 'Update Preview'}
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  Reset to Default
                </button>
              </div>
            </div>
          )}

          {/* Test Email */}
          <div className="border-t border-slate-100 pt-4">
            <label className="mb-1.5 block text-sm font-bold text-slate-700">Send Test Email First</label>
            <div className="flex gap-2">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-park-blue focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSendTest}
                disabled={sending}
                className="rounded-xl border border-park-blue px-4 py-2 text-xs font-bold text-park-blue transition hover:bg-sky-50 disabled:opacity-50"
              >
                Send Test
              </button>
            </div>
          </div>

          {/* Send All */}
          <div className="border-t border-slate-100 pt-4">
            {!confirmingSend ? (
              <button
                type="button"
                onClick={() => setConfirmingSend(true)}
                disabled={sending || selectedRecipientCount === 0}
                className="w-full rounded-xl bg-park-blue px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Send Campaign to {selectedRecipientCount} {selectedRecipientCount === 1 ? 'User' : 'Users'}
              </button>
            ) : (
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-xs font-bold text-amber-900">
                  Confirm sending this email campaign to {selectedRecipientCount} recipient(s)?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSendCampaign}
                    disabled={sending}
                    className="flex-1 rounded-xl bg-park-blue px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-600 disabled:opacity-50"
                  >
                    {sending ? 'Sending...' : 'Yes, Send Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingSend(false)}
                    disabled={sending}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Preview */}
        <div className="rounded-[2rem] border border-blue-100 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-park-navy">Live Email Preview</h3>
              {activePreview?.subject && (
                <p className="mt-0.5 text-xs text-slate-500">
                  <span className="font-bold text-slate-700">Subject:</span> {activePreview.subject}
                </p>
              )}
            </div>
            {audience === 'both' && (
              <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPreviewTab('host')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    previewTab === 'host' ? 'bg-white text-park-navy shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Host Email ({counts.host})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('driver')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    previewTab === 'driver' ? 'bg-white text-park-navy shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Driver Email ({counts.driver})
                </button>
              </div>
            )}
          </div>

          {activePreview?.html ? (
            <iframe
              title="Email Campaign Preview"
              srcDoc={activePreview.html}
              sandbox=""
              className="h-[580px] w-full rounded-2xl border border-slate-200 bg-slate-50"
            />
          ) : (
            <div className="flex h-[580px] items-center justify-center rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
              {loadingPreview ? 'Loading preview...' : 'Preview unavailable'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default EmailCampaignPanel;
