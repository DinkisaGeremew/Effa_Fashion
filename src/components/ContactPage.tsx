import React, { useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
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

const ATELIER_COORDS = { lat: 8.9983, lng: 38.7867 };

function AtelierMarker() {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={ATELIER_COORDS}
        onClick={() => setInfoOpen(true)}
        title="Effa Fashion Bole Flagship Atelier"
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
          maxWidth={240}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1 text-[#0A0A0A] space-y-1">
            <p className="font-serif text-base font-semibold">Effa Fashion Atelier</p>
            <p className="text-xs text-neutral-600">
              Cameroon Street, Bole Medhanialem, Addis Ababa
            </p>
            <p className="text-xs text-[#B8860B] font-medium">
              Mon – Sat · 9:30 AM – 7:30 PM EAT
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
      setStatusMsg('Your inquiry has been received by our Bole Atelier concierge.');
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
      <div className="border-b border-black/8 pb-8 space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
          Addis Ababa Flagship & Concierge
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#0A0A0A]">
          Contact Us
        </h1>
        <p className="text-sm text-neutral-600 max-w-xl">
          Book a private fitting at our Bole Medhanialem atelier, inquire about bridal or bespoke Habesha Kemis commissions, or reach client support.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Contact Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white border border-black/8 p-7 sm:p-9 space-y-5"
        >
          <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
            Send a Message to the Atelier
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
              placeholder="Private fitting, bespoke Kemis, or order question"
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
              placeholder="Share your sizing, preferred date, or inquiry details..."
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
                <span>Flagship Address</span>
              </div>
              <p className="text-neutral-800 font-medium">Effa Fashion Bole Atelier</p>
              <p className="text-neutral-600 text-xs">
                Cameroon Street, Bole Medhanialem · Addis Ababa, Ethiopia
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <Clock className="w-3.5 h-3.5" />
                <span>Atelier Hours</span>
              </div>
              <p className="text-neutral-800 font-medium">Mon – Sat: 9:30 AM – 7:30 PM</p>
              <p className="text-neutral-600 text-xs">Sunday: By Private Appointment</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <Phone className="w-3.5 h-3.5" />
                <span>Telephone</span>
              </div>
              <p className="text-neutral-800 font-mono text-xs">+251 11 667 8900</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#B8860B] font-semibold">
                <Mail className="w-3.5 h-3.5" />
                <span>Concierge & Social</span>
              </div>
              <p className="text-neutral-800 text-xs">concierge@effafashion.et</p>
              <p className="text-neutral-500 text-xs">
                @effafashion.et · Instagram · Pinterest · TikTok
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
                  Bole Medhanialem, Addis Ababa
                </p>
                <p className="text-xs text-neutral-600 max-w-sm">
                  8.9983° N, 38.7867° E — Map preview activates once Google Maps API key is loaded.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
