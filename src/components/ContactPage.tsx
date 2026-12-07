import React, { useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Clock, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { BRAND_LOGO_IMAGE, CONTACT_INFO } from '../data/catalog';
import { UserProfile } from '../types';

interface ContactPageProps {
  user: UserProfile | null;
  onSubmitInquiry: (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => Promise<void>;
}

const ATELIER_COORDS = CONTACT_INFO.coords;

function AtelierMarker() {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={ATELIER_COORDS}
        onClick={() => setInfoOpen(true)}
        title="Ifa Fashion — Burayu Dire, Beside Commercial Bank of Ethiopia"
      >
        <Pin
          background="#0A0A0A"
          borderColor="#C9A44C"
          glyphColor="#C9A44C"
          scale={1.2}
        />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={290}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1.5 text-[#0A0A0A] space-y-1.5">
            <p className="font-serif text-base font-semibold">Ifa Fashion Showroom</p>
            <p className="text-xs text-neutral-800 font-medium leading-snug">
              {CONTACT_INFO.street}
            </p>
            <p className="text-[11px] text-neutral-500">{CONTACT_INFO.streetLocal}</p>
            <p className="text-xs font-mono text-[#0A0A0A] pt-0.5">
              Tel: {CONTACT_INFO.phoneDisplay} · {CONTACT_INFO.telegramUsername}
            </p>
            <p className="text-[11px] text-[#B8860B] font-medium">
              Open Mon – Sat · 8:30 AM – 8:00 PM
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export const ContactPage: React.FC<ContactPageProps> = ({ user, onSubmitInquiry }) => {
  const [name, setName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setSending(true);
    try {
      await onSubmitInquiry({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      setStatusMsg(
        'Thank you! Your message has been sent to Ifa Fashion (Burayu Dire, beside CBE). Our team will reply shortly.'
      );
      setSubject('');
      setMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <div className="border-b border-black/8 pb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
            Burayu Dire Menswear Showroom
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#0A0A0A]">
            Contact & Exact Address
          </h1>
          <p className="text-sm text-neutral-600 max-w-2xl">
            Visit us at <strong>{CONTACT_INFO.street}</strong> ({CONTACT_INFO.streetLocal}) for Nike & Jordan sneakers, jeans, trousers, jackets, shirts, watches, and deodorants.
          </p>
        </div>

        <div className="w-24 h-24 bg-white border border-black/10 p-1.5 shrink-0">
          <img
            src={BRAND_LOGO_IMAGE}
            alt="Ifa Fashion brand logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Contact Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white border border-black/8 p-7 sm:p-9 space-y-5"
        >
          <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
            Send a Message to the Store
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">
              Subject *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Nike/Jordan shoe size, jeans, jacket, watch, or delivery inquiry"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">
              Message *
            </label>
            <textarea
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share your shoe/trouser size, product question, or pickup preference..."
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
            />
          </div>

          {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
          {statusMsg && <p className="text-xs text-emerald-800">{statusMsg}</p>}

          <button
            type="submit"
            disabled={sending}
            className="px-6 py-3.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center gap-2 hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Sending...' : 'Send Message'}</span>
          </button>
        </form>

        {/* Boutique Details & Google Map */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-black/8 p-7 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <MapPin className="w-3.5 h-3.5" />
                <span>Exact Address</span>
              </div>
              <p className="text-neutral-900 font-medium">{CONTACT_INFO.street}</p>
              <p className="text-neutral-500 text-xs">{CONTACT_INFO.streetLocal}</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <Clock className="w-3.5 h-3.5" />
                <span>Store Hours</span>
              </div>
              <p className="text-neutral-800 font-medium">Mon – Sat: 8:30 AM – 8:00 PM</p>
              <p className="text-neutral-600 text-xs">Sunday: Open by Appointment</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <Phone className="w-3.5 h-3.5" />
                <span>Direct Phone</span>
              </div>
              <a
                href={CONTACT_INFO.phoneHref}
                className="text-neutral-900 font-mono text-sm font-semibold hover:text-[#B8860B] transition-colors inline-block"
              >
                {CONTACT_INFO.phoneDisplay}
              </a>
              <p className="text-neutral-500 text-xs">Call for instant sizing & delivery</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Telegram Channel & Direct</span>
              </div>
              <p className="text-xs">
                <span className="text-neutral-500">Channel: </span>
                <a
                  href={CONTACT_INFO.telegramChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0A0A0A] font-medium underline hover:text-[#B8860B]"
                >
                  {CONTACT_INFO.telegramChannelHandle}
                </a>
              </p>
              <p className="text-xs">
                <span className="text-neutral-500">Username: </span>
                <a
                  href={CONTACT_INFO.telegramUserUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0A0A0A] font-mono font-semibold underline hover:text-[#B8860B]"
                >
                  {CONTACT_INFO.telegramUsername}
                </a>
              </p>
            </div>
          </div>

          <div className="bg-[#F3F1EC] border border-black/10 h-[380px] w-full overflow-hidden relative">
            {mapsApiKey ? (
              <APIProvider apiKey={mapsApiKey} language="en" region="ET" libraries={['marker']}>
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={ATELIER_COORDS}
                  defaultZoom={15}
                  gestureHandling="cooperative"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <AtelierMarker />
                </GoogleMap>
              </APIProvider>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center space-y-2">
                <MapPin className="w-7 h-7 text-[#B8860B]" />
                <p className="font-serif text-xl font-semibold text-[#0A0A0A]">
                  {CONTACT_INFO.street}
                </p>
                <p className="text-xs text-neutral-600 max-w-sm">
                  {CONTACT_INFO.streetLocal} · Tel: {CONTACT_INFO.phoneDisplay} · Telegram:{' '}
                  {CONTACT_INFO.telegramUsername}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
