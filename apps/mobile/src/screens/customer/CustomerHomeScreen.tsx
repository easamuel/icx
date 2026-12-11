import React, { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatNaira } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { STUDIO_ENV } from '../../config/env';

const HERO_PRESETS = [
  {
    id: 'editorial',
    label: 'Editorial Skin & Color Grade',
    package: 'High-End Frequency Separation • ₦6,000 / frame',
    turnaround: '48h Turnaround',
    image:
      'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=1200&q=90',
  },
  {
    id: 'fashion',
    label: 'Ankara Couture & Fashion Mastering',
    package: 'Commercial Campaign Composite • ₦12,000 / frame',
    turnaround: '72h Turnaround',
    image:
      'https://images.unsplash.com/photo-1523824921871-d6f1a15151f1?auto=format&fit=crop&w=1200&q=90',
  },
  {
    id: 'bridal',
    label: 'Fine-Art Melanin Beauty & Bridal',
    package: 'Essential Studio Color & Exposure • ₦2,500 / frame',
    turnaround: '24h Turnaround',
    image:
      'https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=1200&q=90',
  },
] as const;

const FEATURED_PHOTOGRAPHERS = [
  {
    name: 'Adesua Nwosu Studios',
    specialty: 'Editorial Fashion & Ankara Couture Portraiture',
    location: 'Victoria Island, Lagos',
    rating: '4.98',
    startingPrice: 15000000,
    image:
      'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=900&q=85',
  },
  {
    name: 'Kolawole Olanrewaju Visuals',
    specialty: 'Traditional Society Weddings & Bridal Editorial',
    location: 'Ikoyi, Lagos',
    rating: '4.95',
    startingPrice: 22000000,
    image:
      'https://images.unsplash.com/photo-1531123414780-f74242c2b052?auto=format&fit=crop&w=900&q=85',
  },
  {
    name: 'Ngozi Ezeani Studio',
    specialty: 'C-Suite Boardroom Portraiture & Beauty Campaigns',
    location: 'Maitama, Abuja',
    rating: '4.92',
    startingPrice: 18000000,
    image:
      'https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=900&q=85',
  },
  {
    name: 'Obinna Adeleke Commercial',
    specialty: 'Commercial Campaigns, Architecture & Lookbooks',
    location: 'Lekki Phase 1, Lagos',
    rating: '4.96',
    startingPrice: 20000000,
    image:
      'https://images.unsplash.com/photo-1531384441138-2736e62e0919?auto=format&fit=crop&w=900&q=85',
  },
] as const;

const FEATURED_GEAR = [
  {
    name: 'RED V-RAPTOR 8K VV Cinema Production Pack',
    category: 'Digital Cinema Camera',
    specs: '8K VV 120fps • V-Lock Expander • 7" DSMC3 LCD • 2TB CFexpress',
    dailyPrice: 22000000,
    units: 2,
    image:
      'https://images.unsplash.com/photo-1589872307379-0ffdf9829123?auto=format&fit=crop&w=900&q=85',
  },
  {
    name: 'Hasselblad X2D 100C Medium Format Kit',
    category: '100MP Medium Format',
    specs: '16-Bit Color • 15-Stop Dynamic Range • XCD 55V & 90V Lenses',
    dailyPrice: 14500000,
    units: 2,
    image:
      'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=900&q=85',
  },
  {
    name: 'Profoto Pro-11 2400 AirTTL Studio Pack',
    category: 'Commercial Strobe Lighting',
    specs: '2400Ws Generator • 2x ProHead Plus • 1/80,000s Freeze • 5ft Octa',
    dailyPrice: 9500000,
    units: 2,
    image:
      'https://images.unsplash.com/photo-1527011046414-4781f1f94f8c?auto=format&fit=crop&w=900&q=85',
  },
  {
    name: 'Sony Alpha A1 50.1MP Mirrorless Body',
    category: 'Flagship Full-Frame Stills & 8K',
    specs: '50.1MP Stacked Sensor • 30fps Blackout-Free • Dual 160GB CFexpress',
    dailyPrice: 6500000,
    units: 3,
    image:
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=85',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: 'STEP 01',
    title: 'Configure & Lock Your Brief',
    desc: 'Select your retouching package, photographer time slot (locked for 48h), or equipment rental dates (locked for 30m at checkout).',
  },
  {
    step: 'STEP 02',
    title: 'Resumable Studio Transfer',
    desc: 'Upload high-resolution RAW, TIFF, HEIC, or JPEG files up to 50 MB each. Interrupted uploads resume from the exact byte.',
  },
  {
    step: 'STEP 03',
    title: 'Inspect Watermarked Proofs',
    desc: 'Compare before and after retouches side-by-side in our loupe and submit pinpointed revision notes per photo.',
  },
  {
    step: 'STEP 04',
    title: 'Unlock 24h Signed Master ZIP',
    desc: 'Once your balance is settled via Paystack, generate an encrypted 24-hour direct download link for your clean, full-resolution files.',
  },
] as const;

const FAQS = [
  {
    q: 'How does the 70% deposit and watermarked proof review work for Photo Retouching?',
    a: 'When ordering photo editing, you can choose to pay a 70% deposit upfront (or 100% upfront). Once our senior retouchers complete your order, you inspect the high-resolution watermarked proofs using our interactive Before/After loupe, request any free revisions per photo, and settle the remaining 30% balance only when you are ready to download the uncompressed, un-watermarked master ZIP.',
  },
  {
    q: 'What happens when I request a time slot with an ICX Photographer?',
    a: 'Selecting a free slot places an exclusive 48-hour reservation hold on that photographer’s calendar so no other client can take your time. Once the photographer confirms availability in their portal, you receive an instant payment link to finalize the shoot booking.',
  },
  {
    q: 'How do you prevent double-booking on multi-unit camera and lighting rentals?',
    a: 'Every equipment item tracks live daily unit inventory. When you proceed to checkout, our reservation engine locks your requested units for 30 minutes while you complete Paystack checkout—guaranteeing zero overlapping double-bookings.',
  },
  {
    q: 'What file formats and sizes are supported for studio uploads?',
    a: 'Our resumable chunked upload engine supports uncompressed JPG, PNG, HEIC, WebP, and 16-bit TIFF files up to 50 MB per image (up to 100 images per order). If your internet connection drops mid-upload, transfers resume from the exact last byte without restarting.',
  },
] as const;

interface CustomerHomeScreenProps {
  onNavigateTab: (
    tab: 'home' | 'editing' | 'bookings' | 'rentals' | 'overview' | 'auth'
  ) => void;
}

/**
 * 1:1 Native Mirror of apps/web/src/app/page.tsx (HomePage):
 * Opens directly on launch with zero login gatekeeper or prescreen,
 * matching https://icxora.com exactly.
 */
export function CustomerHomeScreen({ onNavigateTab }: CustomerHomeScreenProps) {
  const [activePresetIdx, setActivePresetIdx] = useState(0);
  const [sliderPct, setSliderPct] = useState(50);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const activePreset = HERO_PRESETS[activePresetIdx] ?? HERO_PRESETS[0];

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.scrollContent}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
    >
      {/* =====================================================================
          1. ARCHITECTURAL MONOCHROME HERO + LIVE RETOUCHING LOUPE
         ===================================================================== */}
      <View style={styles.heroSection}>
        <Text style={styles.heroHeadline}>
          Where Master Imagery Meets Precision Production.
        </Text>
        <Text style={styles.heroSubtext}>
          Commission magazine-grade photo retouching with 70% deposit protection,
          book vetted editorial photographers with 48-hour exclusive slot holds,
          and rent insured RED, Hasselblad &amp; Profoto cinema gear.
        </Text>

        <View style={styles.heroCtaRow}>
          <Pressable
            onPress={() => onNavigateTab('editing')}
            style={styles.ctaPrimaryWhite}
          >
            <Text style={styles.ctaPrimaryWhiteText}>Photo Retouching →</Text>
          </Pressable>
          <Pressable
            onPress={() => onNavigateTab('bookings')}
            style={styles.ctaSecondaryDark}
          >
            <Text style={styles.ctaSecondaryDarkText}>Book a Photographer</Text>
          </Pressable>
          <Pressable
            onPress={() => onNavigateTab('rentals')}
            style={styles.ctaOutlineDark}
          >
            <Text style={styles.ctaOutlineDarkText}>Rent a Gear</Text>
          </Pressable>
        </View>

        {/* Mini Guarantee Row */}
        <View style={styles.guaranteeGrid}>
          <View style={styles.guaranteeCol}>
            <Text style={styles.guaranteeVal}>70% / 30%</Text>
            <Text style={styles.guaranteeLbl}>Split Deposit Escrow</Text>
          </View>
          <View style={styles.guaranteeCol}>
            <Text style={styles.guaranteeVal}>24h – 72h</Text>
            <Text style={styles.guaranteeLbl}>Guaranteed Turnaround</Text>
          </View>
          <View style={styles.guaranteeCol}>
            <Text style={styles.guaranteeVal}>50 MB / File</Text>
            <Text style={styles.guaranteeLbl}>Resumable RAW/TIFF</Text>
          </View>
        </View>

        {/* Interactive Before/After Showcase Card */}
        <View style={styles.loupeCard}>
          <View style={styles.loupeImageContainer}>
            <Image
              source={{ uri: activePreset.image }}
              style={styles.loupeImage}
              resizeMode="cover"
            />
            <View
              style={[
                styles.loupeBeforeOverlay,
                { width: `${sliderPct}%` },
              ]}
            />
            <View style={styles.loupePillLeft}>
              <Text style={styles.loupePillLeftText}>UNRETOUCHED RAW</Text>
            </View>
            <View style={styles.loupePillRight}>
              <Text style={styles.loupePillRightText}>ICX MASTER GRADE</Text>
            </View>

            <View style={[styles.loupeDivider, { left: `${sliderPct}%` }]}>
              <View style={styles.loupeKnob}>
                <Text style={styles.loupeKnobText}>‹ ›</Text>
              </View>
            </View>

            <View style={styles.loupeBottomBar}>
              <Text style={styles.loupeBottomLabel}>COMPARE:</Text>
              <View style={styles.loupeStepBtns}>
                {[
                  { label: 'RAW', pct: 85 },
                  { label: '50/50', pct: 50 },
                  { label: 'Master', pct: 15 },
                ].map((b) => (
                  <Pressable
                    key={b.label}
                    onPress={() => setSliderPct(b.pct)}
                    style={[
                      styles.loupeStepBtn,
                      sliderPct === b.pct && styles.loupeStepBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.loupeStepBtnText,
                        sliderPct === b.pct && styles.loupeStepBtnTextActive,
                      ]}
                    >
                      {b.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.loupeTurnaround}>{activePreset.turnaround}</Text>
            </View>
          </View>

          <View style={styles.presetTabs}>
            {HERO_PRESETS.map((preset, idx) => {
              const active = idx === activePresetIdx;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setActivePresetIdx(idx)}
                  style={[styles.presetTab, active && styles.presetTabActive]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.presetTabTitle,
                      active && styles.presetTabTitleActive,
                    ]}
                  >
                    {preset.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.presetTabSub,
                      active && styles.presetTabSubActive,
                    ]}
                  >
                    {preset.package}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* =====================================================================
          2. EXECUTIVE STUDIO METRICS BAR
         ===================================================================== */}
      <View style={styles.metricsSection}>
        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Text style={styles.metricNumber}>14,800+</Text>
            <Text style={styles.metricLabel}>
              Commercial &amp; Editorial Frames Mastered
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricNumber}>4.96 ★</Text>
            <Text style={styles.metricLabel}>
              Average Rating Across Vetted Photographers
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricNumber}>₦250M+</Text>
            <Text style={styles.metricLabel}>
              Insured RED, Hasselblad &amp; Profoto Fleet
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricNumber}>100%</Text>
            <Text style={styles.metricLabel}>
              Watermarked Proof Inspection Before Balance
            </Text>
          </View>
        </View>
      </View>

      {/* =====================================================================
          3. THREE INTEGRATED PRODUCTION PILLARS
         ===================================================================== */}
      <View style={styles.lightSection}>
        <Text style={styles.sectionEyebrow}>
          THREE INTEGRATED PRODUCTION PILLARS
        </Text>
        <Text style={styles.sectionHeading}>
          Everything Required for World-Class Visuals.
        </Text>
        <Text style={styles.sectionDesc}>
          One unified client account connects you to our senior retouching suite,
          verified Lagos &amp; Abuja photographers, and cinema equipment vault.
        </Text>

        {/* Pillar 01 */}
        <View style={styles.pillarCard}>
          <Text style={styles.pillarIndex}>01 / POST-PRODUCTION</Text>
          <Text style={styles.pillarTitle}>Bespoke Studio Photo Retouching</Text>
          <Text style={styles.pillarBody}>
            Upload up to 100 uncompressed RAW/TIFF/JPG files per order. Start with a
            70% deposit, review high-resolution proofs with our interactive
            Before/After slider, request revisions per frame, and unlock clean
            masters upon completion.
          </Text>
          <View style={styles.pillarRates}>
            <View style={styles.rateRow}>
              <Text style={styles.rateLabel}>Essential Studio Color &amp; Exposure</Text>
              <Text style={styles.ratePrice}>{formatNaira(250000)} / photo</Text>
            </View>
            <View style={styles.rateRow}>
              <Text style={styles.rateLabel}>Editorial Frequency Separation</Text>
              <Text style={styles.ratePrice}>{formatNaira(600000)} / photo</Text>
            </View>
            <View style={styles.rateRow}>
              <Text style={styles.rateLabel}>Commercial Campaign Composite</Text>
              <Text style={styles.ratePrice}>{formatNaira(1200000)} / photo</Text>
            </View>
          </View>
          <Pressable
            onPress={() => onNavigateTab('editing')}
            style={styles.pillarBtn}
          >
            <Text style={styles.pillarBtnText}>Launch Retouching Wizard →</Text>
          </Pressable>
        </View>

        {/* Pillar 02 */}
        <View style={styles.pillarCard}>
          <Text style={styles.pillarIndex}>02 / TALENT DIRECTORY</Text>
          <Text style={styles.pillarTitle}>Vetted Master Photographers</Text>
          <Text style={styles.pillarBody}>
            Explore curated portfolios across editorial fashion, executive
            portraits, luxury weddings, and commercial campaigns. Reserve any open
            time slot for 48 hours exclusively while the photographer confirms your
            brief.
          </Text>
          <View style={styles.pillarRates}>
            <Text style={styles.checkItem}>
              ✓ Strict portfolio &amp; lighting verification by ICX Directors
            </Text>
            <Text style={styles.checkItem}>
              ✓ 48-hour exclusive slot hold before payment is required
            </Text>
            <Text style={styles.checkItem}>
              ✓ Automated watermarked shoot proof gallery &amp; ZIP delivery
            </Text>
          </View>
          <Pressable
            onPress={() => onNavigateTab('bookings')}
            style={styles.pillarBtn}
          >
            <Text style={styles.pillarBtnText}>
              Explore Photographers &amp; Slots →
            </Text>
          </Pressable>
        </View>

        {/* Pillar 03 */}
        <View style={styles.pillarCard}>
          <Text style={styles.pillarIndex}>03 / CINEMA VAULT</Text>
          <Text style={styles.pillarTitle}>Cinema &amp; Studio Gear Rental</Text>
          <Text style={styles.pillarBody}>
            Reserve multi-unit RED cinema rigs, Hasselblad 100MP medium format
            systems, Sony G-Master lens trinities, and Profoto Pro-11 generators
            with live daily unit availability and 30-minute checkout protection.
          </Text>
          <View style={styles.pillarRates}>
            <Text style={styles.checkItem}>
              ✓ Live 14-day multi-unit availability matrix
            </Text>
            <Text style={styles.checkItem}>
              ✓ 30-minute exclusive inventory lock during checkout
            </Text>
            <Text style={styles.checkItem}>
              ✓ Bench-tested &amp; sensor-cleaned before every dispatch
            </Text>
          </View>
          <Pressable
            onPress={() => onNavigateTab('rentals')}
            style={styles.pillarBtn}
          >
            <Text style={styles.pillarBtnText}>Browse Cinema Gear Catalog →</Text>
          </Pressable>
        </View>
      </View>

      {/* =====================================================================
          4. CURATED MASTER PHOTOGRAPHERS ROSTER PREVIEW
         ===================================================================== */}
      <View style={styles.tintedSection}>
        <Text style={styles.sectionEyebrow}>VERIFIED CREATIVE ROSTER</Text>
        <Text style={styles.sectionHeading}>
          Book Vetted Studio &amp; Location Photographers
        </Text>

        <View style={{ marginTop: 14, gap: 14 }}>
          {FEATURED_PHOTOGRAPHERS.map((photog) => (
            <Pressable
              key={photog.name}
              onPress={() => onNavigateTab('bookings')}
              style={styles.showcaseCard}
            >
              <View style={styles.showcaseImageWrap}>
                <Image
                  source={{ uri: photog.image }}
                  style={styles.showcaseImage}
                  resizeMode="cover"
                />
                <View style={styles.showcaseBadgeLeft}>
                  <Text style={styles.showcaseBadgeLeftText}>VERIFIED ROSTER</Text>
                </View>
                <View style={styles.showcaseBadgeRight}>
                  <Text style={styles.showcaseBadgeRightText}>
                    ★ {photog.rating}
                  </Text>
                </View>
              </View>
              <View style={styles.showcaseBody}>
                <Text style={styles.showcaseTitle}>{photog.name}</Text>
                <Text style={styles.showcaseSub}>{photog.specialty}</Text>
                <Text style={styles.showcaseLoc}>📍 {photog.location}</Text>
                <View style={styles.showcaseFooter}>
                  <View>
                    <Text style={styles.fromLabel}>PACKAGES FROM</Text>
                    <Text style={styles.fromPrice}>
                      {formatNaira(photog.startingPrice)}
                    </Text>
                  </View>
                  <View style={styles.bookSlotChip}>
                    <Text style={styles.bookSlotChipText}>Book Slot →</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      {/* =====================================================================
          5. FLAGSHIP CINEMA & LIGHTING GEAR VAULT
         ===================================================================== */}
      <View style={styles.lightSection}>
        <Text style={styles.sectionEyebrow}>REAL-TIME MULTI-UNIT FLEET</Text>
        <Text style={styles.sectionHeading}>
          Rent Cinema Cameras, Medium Format &amp; Profoto Lighting
        </Text>

        <View style={{ marginTop: 14, gap: 14 }}>
          {FEATURED_GEAR.map((item) => (
            <Pressable
              key={item.name}
              onPress={() => onNavigateTab('rentals')}
              style={styles.showcaseCard}
            >
              <View style={styles.showcaseImageWrap}>
                <Image
                  source={{ uri: item.image }}
                  style={styles.showcaseImage}
                  resizeMode="cover"
                />
                <View style={styles.showcaseBadgeLeft}>
                  <Text style={styles.showcaseBadgeLeftText}>
                    {item.category.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.unitsBadgeBottom}>
                  <Text style={styles.unitsBadgeBottomText}>
                    {item.units} UNITS IN VAULT
                  </Text>
                </View>
              </View>
              <View style={styles.showcaseBody}>
                <Text style={styles.showcaseTitle}>{item.name}</Text>
                <Text style={styles.showcaseSub}>{item.specs}</Text>
                <View style={styles.showcaseFooter}>
                  <View>
                    <Text style={styles.fromLabel}>DAILY RATE</Text>
                    <Text style={styles.fromPrice}>
                      {formatNaira(item.dailyPrice)} / day
                    </Text>
                  </View>
                  <View style={styles.bookSlotChip}>
                    <Text style={styles.bookSlotChipText}>Hold Dates</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      {/* =====================================================================
          6. HOW THE ICX STUDIO WORKFLOW PROTECTS EVERY CLIENT
         ===================================================================== */}
      <View style={styles.darkWorkflowSection}>
        <Text style={styles.darkSectionEyebrow}>ENGINEERED FOR TRUST</Text>
        <Text style={styles.darkSectionHeading}>
          Zero Guesswork from Upload to Final Master Delivery.
        </Text>

        <View style={{ marginTop: 16, gap: 12 }}>
          {WORKFLOW_STEPS.map((w) => (
            <View key={w.step} style={styles.workflowCard}>
              <View style={styles.workflowStepPill}>
                <Text style={styles.workflowStepPillText}>{w.step}</Text>
              </View>
              <Text style={styles.workflowCardTitle}>{w.title}</Text>
              <Text style={styles.workflowCardDesc}>{w.desc}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* =====================================================================
          7. FREQUENTLY ASKED QUESTIONS
         ===================================================================== */}
      <View style={styles.lightSection}>
        <Text style={[styles.sectionEyebrow, { textAlign: 'center' }]}>
          STUDIO SUPPORT FAQ
        </Text>
        <Text
          style={[
            styles.sectionHeading,
            { textAlign: 'center', marginBottom: 16 },
          ]}
        >
          Frequently Asked Questions
        </Text>

        <View style={{ gap: 10 }}>
          {FAQS.map((item, idx) => {
            const open = openFaqIdx === idx;
            return (
              <View key={item.q} style={styles.faqBox}>
                <Pressable
                  onPress={() => setOpenFaqIdx(open ? null : idx)}
                  style={styles.faqHeader}
                >
                  <Text style={styles.faqQuestion}>{item.q}</Text>
                  <Text style={styles.faqArrow}>{open ? '▲' : '▼'}</Text>
                </Pressable>
                {open ? (
                  <View style={styles.faqBodyWrap}>
                    <Text style={styles.faqAnswer}>{item.a}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {/* =====================================================================
          8. OFFICIAL STUDIO FOOTER (1:1 WITH AppFooter.tsx)
         ===================================================================== */}
      <View style={styles.footerSection}>
        <IcxLogoMobile variant="light" />
        <Text style={styles.footerTagline}>
          Professional photo editing, trusted photographers, and camera &amp;
          lighting rentals in Lagos and Abuja.
        </Text>
        <Text style={styles.footerInfoText}>
          📍 Victoria Island &amp; Lekki Phase 1, Lagos • Maitama, Abuja
        </Text>
        <Text style={styles.footerInfoText}>
          📞 +234 (0) 801 000 0001 • ✉ support@icxora.com
        </Text>

        <View style={styles.footerLegalRow}>
          <Pressable
            onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/privacy`)}
          >
            <Text style={styles.footerLegalLink}>Privacy Policy</Text>
          </Pressable>
          <Text style={styles.footerDot}>•</Text>
          <Pressable
            onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/terms`)}
          >
            <Text style={styles.footerLegalLink}>Terms of Service</Text>
          </Pressable>
          <Text style={styles.footerDot}>•</Text>
          <Pressable
            onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/support`)}
          >
            <Text style={styles.footerLegalLink}>Support Desk</Text>
          </Pressable>
        </View>

        <Text style={styles.copyrightText}>
          © {new Date().getFullYear()} ICX Studios Limited. All rights reserved.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 0,
    backgroundColor: '#09090B',
  },
  heroSection: {
    backgroundColor: '#09090B',
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 28,
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  heroHeadline: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  heroSubtext: {
    color: '#A1A1AA',
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 12,
  },
  heroCtaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 18,
  },
  ctaPrimaryWhite: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  ctaPrimaryWhiteText: {
    color: '#09090B',
    fontSize: 13,
    fontWeight: '900',
  },
  ctaSecondaryDark: {
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#3F3F46',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  ctaSecondaryDarkText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  ctaOutlineDark: {
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  ctaOutlineDarkText: {
    color: '#D4D4D8',
    fontSize: 13,
    fontWeight: '700',
  },
  guaranteeGrid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#27272A',
    marginTop: 22,
    paddingTop: 16,
    gap: 10,
  },
  guaranteeCol: {
    flex: 1,
  },
  guaranteeVal: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  guaranteeLbl: {
    color: '#A1A1AA',
    fontSize: 10.5,
    marginTop: 2,
  },
  loupeCard: {
    marginTop: 22,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 22,
    padding: 10,
  },
  loupeImageContainer: {
    height: 310,
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#09090B',
  },
  loupeImage: {
    width: '100%',
    height: '100%',
  },
  loupeBeforeOverlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(60, 45, 30, 0.22)',
  },
  loupePillLeft: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  loupePillLeftText: {
    color: '#E4E4E7',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  loupePillRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  loupePillRightText: {
    color: '#09090B',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  loupeDivider: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#FFFFFF',
  },
  loupeKnob: {
    position: 'absolute',
    top: '45%',
    marginLeft: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loupeKnobText: {
    color: '#09090B',
    fontSize: 12,
    fontWeight: '900',
  },
  loupeBottomBar: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(0,0,0,0.82)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  loupeBottomLabel: {
    color: '#D4D4D8',
    fontSize: 10,
    fontWeight: '800',
  },
  loupeStepBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  loupeStepBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#27272A',
  },
  loupeStepBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  loupeStepBtnText: {
    color: '#E4E4E7',
    fontSize: 10,
    fontWeight: '700',
  },
  loupeStepBtnTextActive: {
    color: '#09090B',
    fontWeight: '900',
  },
  loupeTurnaround: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '800',
  },
  presetTabs: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  presetTab: {
    flex: 1,
    backgroundColor: '#09090B',
    borderRadius: 12,
    padding: 8,
  },
  presetTabActive: {
    backgroundColor: '#FFFFFF',
  },
  presetTabTitle: {
    color: '#A1A1AA',
    fontSize: 10.5,
    fontWeight: '800',
  },
  presetTabTitleActive: {
    color: '#09090B',
  },
  presetTabSub: {
    color: '#71717A',
    fontSize: 9,
    marginTop: 2,
  },
  presetTabSubActive: {
    color: '#52525B',
  },
  metricsSection: {
    backgroundColor: '#FAFAFA',
    borderBottomWidth: 1,
    borderBottomColor: '#E4E4E7',
    paddingHorizontal: 18,
    paddingVertical: 20,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  metricItem: {
    width: '47%',
  },
  metricNumber: {
    fontSize: 22,
    fontWeight: '900',
    color: '#09090B',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
    marginTop: 2,
    lineHeight: 15,
  },
  lightSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 28,
    borderBottomWidth: 1,
    borderBottomColor: '#E4E4E7',
  },
  tintedSection: {
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 18,
    paddingVertical: 28,
    borderBottomWidth: 1,
    borderBottomColor: '#E4E4E7',
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#71717A',
    letterSpacing: 1.5,
  },
  sectionHeading: {
    fontSize: 24,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 6,
    letterSpacing: -0.4,
    lineHeight: 30,
  },
  sectionDesc: {
    fontSize: 13,
    color: '#52525B',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 16,
  },
  pillarCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
  },
  pillarIndex: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#A1A1AA',
    letterSpacing: 1.2,
  },
  pillarTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 8,
  },
  pillarBody: {
    fontSize: 13,
    color: '#52525B',
    lineHeight: 19,
    marginTop: 6,
  },
  pillarRates: {
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    marginTop: 14,
    paddingTop: 12,
    gap: 8,
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3F3F46',
  },
  ratePrice: {
    fontSize: 12,
    fontWeight: '900',
    color: '#09090B',
  },
  checkItem: {
    fontSize: 12,
    color: '#3F3F46',
    fontWeight: '600',
  },
  pillarBtn: {
    marginTop: 16,
    backgroundColor: '#09090B',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  pillarBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  showcaseCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 22,
    overflow: 'hidden',
  },
  showcaseImageWrap: {
    height: 190,
    width: '100%',
    backgroundColor: '#18181B',
    position: 'relative',
  },
  showcaseImage: {
    width: '100%',
    height: '100%',
  },
  showcaseBadgeLeft: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(9,9,11,0.85)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  showcaseBadgeLeftText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  showcaseBadgeRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  showcaseBadgeRightText: {
    color: '#09090B',
    fontSize: 10.5,
    fontWeight: '900',
  },
  unitsBadgeBottom: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: '#059669',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  unitsBadgeBottomText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  showcaseBody: {
    padding: 16,
  },
  showcaseTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#09090B',
  },
  showcaseSub: {
    fontSize: 12,
    color: '#52525B',
    marginTop: 4,
    lineHeight: 17,
  },
  showcaseLoc: {
    fontSize: 11.5,
    color: '#71717A',
    marginTop: 6,
  },
  showcaseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    marginTop: 12,
    paddingTop: 12,
  },
  fromLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#A1A1AA',
    letterSpacing: 0.6,
  },
  fromPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 2,
  },
  bookSlotChip: {
    backgroundColor: '#F4F4F5',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bookSlotChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#09090B',
  },
  darkWorkflowSection: {
    backgroundColor: '#09090B',
    paddingHorizontal: 18,
    paddingVertical: 28,
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  darkSectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#A1A1AA',
    letterSpacing: 1.5,
  },
  darkSectionHeading: {
    fontSize: 24,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 6,
    lineHeight: 30,
  },
  workflowCard: {
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 20,
    padding: 18,
  },
  workflowStepPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
  },
  workflowStepPillText: {
    color: '#09090B',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  workflowCardTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  workflowCardDesc: {
    color: '#A1A1AA',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  faqBox: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FAFAFA',
    borderRadius: 16,
    overflow: 'hidden',
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#09090B',
    lineHeight: 19,
  },
  faqArrow: {
    fontSize: 11,
    color: '#52525B',
    fontWeight: '900',
  },
  faqBodyWrap: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  faqAnswer: {
    fontSize: 12.5,
    color: '#52525B',
    lineHeight: 19,
  },
  footerSection: {
    backgroundColor: '#09090B',
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 56,
    gap: 8,
  },
  footerTagline: {
    color: '#A1A1AA',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  footerInfoText: {
    color: '#A1A1AA',
    fontSize: 11.5,
    marginTop: 2,
  },
  footerLegalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#27272A',
  },
  footerLegalLink: {
    color: '#D4D4D8',
    fontSize: 11.5,
    fontWeight: '700',
  },
  footerDot: {
    color: '#52525B',
    fontSize: 11,
  },
  copyrightText: {
    color: '#71717A',
    fontSize: 11,
    marginTop: 4,
  },
});
