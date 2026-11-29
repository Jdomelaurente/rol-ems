'use client'

import { MapPin, ArrowUpRight } from 'lucide-react'

interface LocationItem {
  id: string
  number: string
  category: string
  name: string
  address: string
  note: string
  hours: string
  searchQuery: string
  directionsUrl: string
}

const LOCATIONS: LocationItem[] = [
  {
    id: 'rol-ems-resort',
    number: '01',
    category: 'Resort & Retreat',
    name: 'ROL-EMS Resort',
    address: 'Brgy. Sto. Niño, Magallanes, Agusan del Norte, 8604, Philippines',
    note: 'Riverside cottages, pool house, private pavilions & coastal relaxation.',
    hours: 'Open daily · 8:00 AM – 10:00 PM',
    searchQuery: 'ROL-EMS Resort, Brgy. Sto. Niño, Magallanes, Agusan del Norte, 8604, Philippines',
    directionsUrl:
      'https://www.google.com/maps/dir/?api=1&destination=ROL-EMS+Resort,+Brgy.+Sto.+Ni%C3%B1o,+Magallanes,+Agusan+del+Norte,+8604,+Philippines',
  },
  {
    id: 'rebar-sports',
    number: '02',
    category: 'Sports Facility',
    name: 'REBAR Sports',
    address: 'Buhang, Magallanes, Agusan del Norte, Philippines',
    note: 'Pickleball & badminton courts, player lounge, pro shop & tournament grounds.',
    hours: 'Open daily · 6:00 AM – 10:00 PM',
    searchQuery: 'REBAR Sports, Buhang, Magallanes, Agusan del Norte, Philippines',
    directionsUrl:
      'https://www.google.com/maps/dir/?api=1&destination=REBAR+Sports,+Buhang,+Magallanes,+Agusan+del+Norte,+Philippines',
  },
]

function getEmbedUrl(query: string): string {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY
  if (apiKey) {
    return `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${encodeURIComponent(query)}`
  }
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=16&ie=UTF8&iwloc=&output=embed`
}

export default function LocationMaps() {
  return (
    <section
      data-reveal
      id="locations"
      className="reveal relative bg-[#1E5336] px-6 py-20 text-[#FDFBF7] sm:py-28 lg:px-10 lg:py-36"
    >
      {/* Legacy anchor compatibility */}
      <span id="queue" className="absolute -top-24 left-0 h-0 w-0 opacity-0" aria-hidden="true" />

      <div className="mx-auto max-w-7xl">
        {/* Editorial Section Header */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#FDFBF7]/20 pb-10 sm:pb-14 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#E1A728]">
              Locations & Access
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-[0.95] tracking-[-0.05em] sm:text-5xl md:text-6xl lg:text-7xl">
              Where to find us.
            </h2>
          </div>
          <p className="max-w-md text-xs sm:text-sm font-light leading-6 text-[#FDFBF7]/75">
            Two distinct destinations in Magallanes, Agusan del Norte. Visit our resort retreat for leisure and events, or head to our athletic complex for court play.
          </p>
        </div>

        {/* Two-Column Minimalist Editorial Map Grid */}
        <div className="mt-14 grid grid-cols-1 gap-14 sm:mt-18 lg:mt-20 lg:grid-cols-2 lg:gap-14">
          {LOCATIONS.map((loc) => {
            const embedUrl = getEmbedUrl(loc.searchQuery)

            return (
              <article key={loc.id} className="flex flex-col justify-between">
                <div>
                  {/* Location Meta & Label */}
                  <div className="flex items-center justify-between border-b border-[#FDFBF7]/15 pb-3">
                    <span className="text-[10px] uppercase tracking-[0.2em] text-[#E1A728]">
                      {loc.number} — {loc.category}
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-[#FDFBF7]/50">
                      Magallanes
                    </span>
                  </div>

                  {/* Heading & Address */}
                  <div className="mt-4">
                    <h3 className="font-serif text-3xl sm:text-4xl tracking-tight text-[#FDFBF7]">
                      {loc.name}
                    </h3>
                    <div className="mt-3 flex items-start gap-2 text-xs sm:text-sm font-light leading-relaxed text-[#FDFBF7]/80">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-[#E1A728]" />
                      <span>{loc.address}</span>
                    </div>
                    <p className="mt-1 pl-[23px] text-[11px] font-light text-[#FDFBF7]/55">
                      {loc.note}
                    </p>
                  </div>

                  {/* Interactive Map Frame */}
                  <div className="mt-6">
                    <div className="relative h-[340px] sm:h-[380px] md:h-[420px] w-full border border-[#FDFBF7]/20 bg-[#143924]">
                      {/* Simple unobtrusive marker tag */}
                      <div className="pointer-events-none absolute left-3 top-3 z-10 border border-[#FDFBF7]/20 bg-[#1E5336]/90 px-2.5 py-1 text-[10px] uppercase tracking-wider text-[#FDFBF7] backdrop-blur-xs">
                        <span className="text-[#E1A728]">●</span> {loc.name}
                      </div>

                      {/* Interactive Google Map iframe */}
                      <iframe
                        src={embedUrl}
                        title={`Interactive map of ${loc.name} located at ${loc.address}`}
                        className="h-full w-full border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        allowFullScreen
                      />
                    </div>
                  </div>
                </div>

                {/* Footer with Minimalist "Get Directions" text link */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#FDFBF7]/15 pt-4">
                  <a
                    href={loc.directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1.5 border-b border-[#E1A728] pb-1 text-[11px] uppercase tracking-[0.18em] text-[#E1A728] transition-colors hover:border-[#FDFBF7] hover:text-[#FDFBF7]"
                  >
                    <span>Get Directions</span>
                    <ArrowUpRight
                      size={13}
                      className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </a>

                  <span className="text-[10px] uppercase tracking-[0.14em] text-[#FDFBF7]/50">
                    {loc.hours}
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
