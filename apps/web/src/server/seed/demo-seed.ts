import {
  getDhakaTodayDate,
  type Appointment,
  type Chamber,
  type ContentItem,
  type Doctor,
  type DoorRequest,
  type Membership,
  type Notification,
  type Patient,
  type Payment,
  type ScheduleRule,
  type Session,
  type Visit,
} from '@mychamber/shared';
import type { DatabaseState } from '../adapters/types';

export const DEMO_DOCTOR_ID = 'dr-rafiqul-demo';
export const DEMO_ALSHIFA_CHAMBER_ID = 'ch-alshifa';
export const DEMO_CAREPLUS_CHAMBER_ID = 'ch-careplus';
export const DEMO_CUMILLA_CHAMBER_ID = 'ch-cumilla';
export const DEMO_DOCTOR_PHOTO_URL = '/images/demo-doctor-portrait.jpg';

/**
 * Returns Blueprint V2 educational articles, videos, and chamber media gallery items
 * for the Demo Doctor.
 */
export function createDemoV2Contents(nowIso: string): ContentItem[] {
  return [
    // 3 evidence-based bilingual Health Awareness Articles
    {
      id: 'cnt-art-1',
      doctorId: DEMO_DOCTOR_ID,
      type: 'article',
      slug: 'understanding-blood-pressure-readings-at-home',
      title: {
        en: 'Understanding Blood Pressure Readings at Home',
        bn: 'বাসায় ব্লাড প্রেশার মাপার ফলাফল বোঝার নিয়ম',
      },
      body: {
        en: 'A blood pressure reading records two numbers in millimeters of mercury (mmHg): the upper number (systolic) reflects pressure when the heart contracts, and the lower number (diastolic) reflects pressure while the heart rests between beats. Single readings naturally fluctuate with stress, caffeine, physical exertion, or poor sleep.\n\nFor a meaningful trend before your chamber visit, measure twice daily (morning before medicine and evening before dinner) for 5 to 7 days after sitting quietly for 5 minutes. Record the date, time, and both numbers in a notebook or phone note so your physician can evaluate patterns rather than a single isolated reading.\n\nEducational note: This guide is for general health awareness only and does not replace personal medical assessment. Seek immediate emergency care for severe chest pain, sudden weakness, breathing difficulty, or dangerously elevated readings with symptoms.',
        bn: 'ব্লাড প্রেশারের রিডিংয়ে দুটি সংখ্যা থাকে (mmHg এককে): ওপরের সংখ্যাটি (সিস্টোলিক) হৃৎপিণ্ড সংকুচিত হওয়ার সময় চাপ নির্দেশ করে এবং নিচের সংখ্যাটি (ডায়াস্টোলিক) দুটি স্পন্দনের মাঝে বিশ্রামের চাপ বোঝায়। মানসিক চাপ, চা-কফি, পরিশ্রম বা কম ঘুমের কারণে একবারের রিডিং স্বাভাবিকভাবেই ওঠানামা করতে পারে।\n\nচেম্বারে আসার আগে সঠিক ধারণা পেতে ৫ থেকে ৭ দিন সকালে ওষুধ খাওয়ার আগে ও সন্ধ্যায় ৫ মিনিট শান্ত হয়ে বসে প্রেশার মাপুন। তারিখ, সময় ও দুটি সংখ্যা লিখে নিয়ে এলে চিকিৎসকের জন্য ধারাবাহিক প্রবণতা মূল্যায়ন করা সহজ হয়।\n\nসতর্কীকরণ: এই তথ্য কেবল সাধারণ স্বাস্থ্য সচেতনতার জন্য, সরাসরি চিকিৎসকের পরামর্শের বিকল্প নয়। তীব্র বুক ব্যথা, শ্বাসকষ্ট বা হঠাৎ দুর্বলতা দেখা দিলে দ্রুত জরুরি বিভাগে যোগাযোগ করুন।',
      },
      mediaUrl: '/images/demo-bp-monitor-guide.jpg',
      sortOrder: 1,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-art-2',
      doctorId: DEMO_DOCTOR_ID,
      type: 'article',
      slug: 'preparing-for-echocardiogram-and-ecg',
      title: {
        en: 'Preparing for an Echocardiogram & ECG',
        bn: 'ইকোকার্ডিওগ্রাম ও ইসিজি পরীক্ষার পূর্বপ্রস্তুতি',
      },
      body: {
        en: 'An electrocardiogram (ECG) records the electrical rhythm of the heart in a few painless minutes, while a transthoracic echocardiogram (Echo) uses safe ultrasound waves to visualize heart valves and pumping function. Neither test involves radiation.\n\nWear comfortable two-piece clothing so chest leads or the ultrasound probe can be placed easily, and avoid applying heavy lotions or oils to the chest on the morning of the test. Continue your prescribed regular medicines unless your physician specifically instructs otherwise, and bring any prior ECG or Echo reports so changes can be compared side by side.\n\nEducational note: Diagnostic interpretation depends on clinical history and physical examination. Always review test results with a registered physician.',
        bn: 'ইসিজি (ECG) কয়েক মিনিটের মধ্যে ব্যথাহীনভাবে হৃৎপিণ্ডের বৈদ্যুতিক স্পন্দন রেকর্ড করে এবং ইকোকার্ডিওগ্রাম (Echo) নিরাপদ আল্ট্রাসাউন্ড তরঙ্গের মাধ্যমে হৃৎপিণ্ডের ভালভ ও পাম্পিং ক্ষমতা দেখায়। এই দুই পরীক্ষায় কোনো রেডিয়েশন ব্যবহার করা হয় না।\n\nপরীক্ষার দিন আরামদায়ক ঢিলেঢালা পোশাক পরুন এবং বুকের ত্বকে ভারী তেল বা লোশন লাগানো থেকে বিরত থাকুন। চিকিৎসক আলাদাভাবে না বললে নিয়মিত ওষুধ চালিয়ে যান এবং তুলনার সুবিধার্থে পূর্বের ইসিজি বা ইকো রিপোর্ট সাথে নিয়ে আসুন।\n\nসতর্কীকরণ: পরীক্ষার ফলাফল রোগীর লক্ষণ ও শারীরিক পরীক্ষার সাথে মিলিয়ে নিবন্ধিত চিকিৎসকের মাধ্যমে ব্যাখ্যা করা আবশ্যক।',
      },
      mediaUrl: '/images/demo-ecg-cardiology-prep.jpg',
      sortOrder: 2,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-art-3',
      doctorId: DEMO_DOCTOR_ID,
      type: 'article',
      slug: 'managing-salt-and-sleep-for-heart-health',
      title: {
        en: 'Managing Salt and Sleep for Heart Health',
        bn: 'হৃদযন্ত্রের সুস্থতায় লবণ ও ঘুমের ভূমিকা',
      },
      body: {
        en: 'Excess dietary sodium encourages fluid retention and raises blood pressure over time. Practical steps for Bangladeshi households include skipping extra raw salt on the dining table, limiting salty pickles, instant noodles, and processed snacks, and seasoning home meals with herbs, lemon, garlic, or mild spices instead.\n\nConsistent sleep is equally important for cardiovascular health. Aim for a regular 7 to 8 hour sleep window, dim bright screens 45 minutes before bed, and avoid late-evening caffeine. Mention loud snoring, daytime sleepiness, or morning headaches during your consultation, as untreated sleep disorders can make blood pressure harder to control.\n\nEducational note: Lifestyle habits complement—rather than replace—prescribed medical therapy. Never stop blood pressure or heart medication without discussing with your doctor.',
        bn: 'খাবারে অতিরিক্ত সোডিয়াম শরীরে পানি ধরে রাখে এবং দীর্ঘমেয়াদে রক্তচাপ বাড়িয়ে দেয়। আমাদের দৈনন্দিন খাদ্যাভ্যাসে পাতে আলাদা কাঁচা লবণ না নেওয়া, আচার, চানাচুর, ইনস্ট্যান্ট নুডলস ও প্রক্রিয়াজাত নোনতা খাবার কমানো এবং লেবু, রসুন বা স্বাভাবিক মসলা ব্যবহার করা কার্যকর অভ্যাস।\n\nহৃদযন্ত্রের সুস্থতায় নিয়মিত ঘুমও সমান গুরুত্বপূর্ণ। প্রতিদিন নির্দিষ্ট সময়ে ৭ থেকে ৮ ঘণ্টা ঘুমানোর চেষ্টা করুন, ঘুমানোর ৪৫ মিনিট আগে মোবাইল স্ক্রিন কমান এবং সন্ধ্যার পর চা-কফি এড়িয়ে চলুন। অতিরিক্ত নাক ডাকা বা দিনে ঘুম ঘুম ভাব থাকলে পরামর্শের সময় চিকিৎসককে জানান।\n\nসতর্কীকরণ: স্বাস্থ্যকর জীবনযাপন চিকিৎসকের নির্ধারিত ওষুধের সহায়ক, বিকল্প নয়। চিকিৎসকের পরামর্শ ছাড়া কখনোই নিয়মিত ওষুধ বন্ধ করবেন না।',
      },
      mediaUrl: '/images/demo-patient-prep-folder.jpg',
      sortOrder: 3,
      published: true,
      updatedAt: nowIso,
    },
    // 2 bilingual Educational Videos
    {
      id: 'cnt-vid-1',
      doctorId: DEMO_DOCTOR_ID,
      type: 'video',
      slug: 'how-to-measure-bp-correctly-at-home',
      title: {
        en: 'How to Measure BP Correctly at Home (3 min)',
        bn: 'বাসায় সঠিকভাবে ব্লাড প্রেশার মাপার নিয়ম (৩ মিনিট)',
      },
      body: {
        en: '3-minute step-by-step demonstration guide: sit quietly for 5 minutes with your back supported and feet flat on the floor (uncrossed). Rest your bare upper arm on a table at heart level, wrap a properly sized upper-arm cuff snugly above the elbow crease, and remain still without talking during measurement.\n\nTake two readings one minute apart and log the average. Avoid caffeine, smoking, or brisk walking for 30 minutes beforehand. Share your 7-day log during your chamber consultation for accurate clinical review.',
        bn: '৩ মিনিটের ধাপে ধাপে নির্দেশিকা: ৫ মিনিট শান্ত হয়ে চেয়ারে পিঠ ঠেকিয়ে এবং দুই পা সমতলে রেখে বসুন। কনুইয়ের ওপর খালি বাহুতে সঠিক মাপের কাফ বেঁধে হাতটি হৃদপিণ্ডের সমান্তরালে টেবিলের ওপর রাখুন এবং মাপার সময় কথা বলা বা নড়াচড়া থেকে বিরত থাকুন।\n\nএক মিনিট বিরতিতে দুটি রিডিং নিয়ে গড় মান লিখে রাখুন। মাপার ৩০ মিনিট আগে চা-কফি, ধূমপান বা দ্রুত হাঁটা এড়িয়ে চলুন এবং ৭ দিনের তালিকা চেম্বারে সাথে আনুন।',
      },
      mediaUrl: '/images/demo-bp-monitor-guide.jpg',
      sortOrder: 4,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-vid-2',
      doctorId: DEMO_DOCTOR_ID,
      type: 'video',
      slug: 'what-happens-during-preventive-cardiology-visit',
      title: {
        en: 'What Happens During a Preventive Cardiology Visit (2 min)',
        bn: 'প্রতিরোধমূলক হৃদরোগ পরামর্শে যা যা দেখা হয় (২ মিনিট)',
      },
      body: {
        en: '2-minute patient walk-through: learn what to expect during a structured preventive heart and internal medicine checkup. Your consultation starts with reviewing symptoms, family history, and current medications, followed by blood pressure, pulse, and targeted physical examination.\n\nIf you bring recent lipid profile, HbA1c, creatinine, or ECG reports, the physician explains each key finding in plain language and outlines a realistic follow-up plan tailored to your age and risk factors.',
        bn: '২ মিনিটের সংক্ষিপ্ত নির্দেশিকা: প্রতিরোধমূলক হৃদরোগ ও মেডিসিন পরামর্শে কী কী ধাপ অনুসরণ করা হয় তা জানুন। প্রথমে আপনার উপসর্গ, পারিবারিক ইতিহাস ও চলমান ওষুধের তালিকা পর্যালোচনা করা হয় এবং এরপর রক্তচাপ, নাড়ি ও প্রয়োজনীয় শারীরিক পরীক্ষা সম্পন্ন হয়।\n\nলিপিড প্রোফাইল, এইচবিএ১সি, ক্রিয়েটিনিন বা ইসিজি রিপোর্ট থাকলে সেগুলো সহজ ভাষায় ব্যাখ্যা করে আপনার বয়স ও ঝুঁকি অনুযায়ী পরবর্তী ফলো-আপ পরিকল্পনা নির্ধারণ করা হয়।',
      },
      mediaUrl: '/images/demo-ecg-cardiology-prep.jpg',
      sortOrder: 5,
      published: true,
      updatedAt: nowIso,
    },
    // 2 bilingual Chamber Media Gallery items
    {
      id: 'cnt-gal-1',
      doctorId: DEMO_DOCTOR_ID,
      type: 'gallery',
      slug: 'private-consultation-desk-al-shifa',
      title: {
        en: 'Private Consultation Desk — Al-Shifa Chamber (Demo Preview)',
        bn: 'ব্যক্তিগত পরামর্শ কক্ষ — আল-শিফা চেম্বার (ডেমো প্রিভিউ)',
      },
      body: {
        en: 'Quiet, well-lit consultation room arranged for calm patient conversations, side-by-side ECG and lab report review, and comfortable companion seating. Demo chamber environment preview.',
        bn: 'শান্ত ও পর্যাপ্ত আলোযুক্ত পরামর্শ কক্ষ, যেখানে নিরিবিলি পরিবেশে রোগীর কথা শোনা, ইসিজি ও ল্যাব রিপোর্ট পর্যালোচনা এবং সঙ্গীর আরামদায়ক বসার ব্যবস্থা রয়েছে। ডেমো চেম্বার পরিবেশের নমুনা।',
      },
      mediaUrl: '/images/demo-chamber-consultation.jpg',
      sortOrder: 1,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-gal-2',
      doctorId: DEMO_DOCTOR_ID,
      type: 'gallery',
      slug: 'calm-waiting-lounge-low-stress-seating',
      title: {
        en: 'Calm Waiting Lounge — Low-Stress Seating (Demo Preview)',
        bn: 'শান্ত অপেক্ষাগার — আরামদায়ক আসন ব্যবস্থা (ডেমো প্রিভিউ)',
      },
      body: {
        en: 'Low-stress waiting area with accessible seating for elderly patients and guardians, paired with our serial-only live queue monitor for privacy. Demo chamber environment preview.',
        bn: 'প্রবীণ রোগী ও অভিভাবকদের জন্য আরামদায়ক আসনসহ শান্ত অপেক্ষাগার এবং ব্যক্তিগত গোপনীয়তা রক্ষাকারী সিরিয়াল-ভিত্তিক লাইভ কিউ ডিসপ্লে। ডেমো চেম্বার পরিবেশের নমুনা।',
      },
      mediaUrl: '/images/demo-chamber-waiting.jpg',
      sortOrder: 2,
      published: true,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Ensures an existing persisted Demo Doctor database state contains the Blueprint V2
 * portrait photoUrl and initial article/video/gallery seed items without overwriting edits.
 */
export function ensureDemoV2SeedContent(state: DatabaseState): boolean {
  const demoDoctor = state.doctors.find((d) => d.id === DEMO_DOCTOR_ID);
  if (!demoDoctor) return false;

  let changed = false;

  if (!demoDoctor.photoUrl) {
    demoDoctor.photoUrl = DEMO_DOCTOR_PHOTO_URL;
    changed = true;
  }

  const v2Defaults = createDemoV2Contents(new Date().toISOString());
  for (const kind of ['article', 'video', 'gallery'] as const) {
    const hasKind = state.contents.some(
      (c) => c.doctorId === DEMO_DOCTOR_ID && c.type === kind,
    );
    if (!hasKind) {
      state.contents.push(...v2Defaults.filter((c) => c.type === kind));
      changed = true;
    }
  }

  // Backfill editorial cover mediaUrl on seeded V2 articles/videos if absent
  const defaultMediaById = new Map(
    v2Defaults
      .filter((item) => Boolean(item.mediaUrl))
      .map((item) => [item.id, item.mediaUrl!]),
  );
  for (const item of state.contents) {
    if (item.doctorId === DEMO_DOCTOR_ID && !item.mediaUrl) {
      const defaultMedia = defaultMediaById.get(item.id);
      if (defaultMedia) {
        item.mediaUrl = defaultMedia;
        changed = true;
      }
    }
  }

  return changed;
}

function formatYyyyMmDd(date: Date): string {
  return getDhakaTodayDate(date);
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Creates a fresh, schema-consistent Demo Doctor database state for local-first operation and testing.
 */
export function createDemoSeedState(now: Date = new Date()): DatabaseState {
  const nowIso = now.toISOString();
  const todayStr = formatYyyyMmDd(now);
  const tomorrowStr = formatYyyyMmDd(addDays(now, 1));
  const fourDaysAgoIso = addDays(now, -4).toISOString();
  const tenDaysAgoIso = addDays(now, -10).toISOString();
  const thirtyDaysAgoIso = addDays(now, -30).toISOString();

  const doctor: Doctor = {
    id: DEMO_DOCTOR_ID,
    slug: 'dr-rafiqul-hasan',
    domains: ['localhost', 'demo.mychamber.local'],
    name: {
      en: 'Dr. Rafiqul Hasan (DEMO)',
      bn: 'ডা. রফিকুল হাসান (ডেমো)',
    },
    degrees: {
      en: 'MBBS (DMC), FCPS (Medicine), MD (Cardiology) — Demo Profile',
      bn: 'এমবিবিএস (ঢামেক), এফসিপিএস (মেডিসিন), এমডি (কার্ডিওলজি) — ডেমো প্রোফাইল',
    },
    specialty: {
      en: 'Internal Medicine & Cardiology',
      bn: 'মেডিসিন ও হৃদরোগ বিশেষজ্ঞ',
    },
    designation: {
      en: 'Consultant Physician (Demo Profile)',
      bn: 'কনসালট্যান্ট ফিজিশিয়ান (ডেমো প্রোফাইল)',
    },
    bio: {
      en: 'Demonstration chamber profile for MyChamber. Focuses on evidence-based adult internal medicine, hypertension, diabetes, and cardiac risk assessment with clear chamber schedules and transparent serial tracking.',
      bn: 'মাইচেম্বার প্ল্যাটফর্মের ডেমো চিকিৎসক প্রোফাইল। উচ্চ রক্তচাপ, ডায়াবেটিস, সাধারণ মেডিসিন ও হৃদরোগ ঝুঁকি মূল্যায়নে প্রমাণভিত্তিক পরামর্শ এবং স্বচ্ছ সিরিয়াল ব্যবস্থাপনার নমুনা।',
    },
    bmdcNo: 'A-00000-DEMO',
    isDemo: true,
    phone: '01700000000',
    whatsapp: '01700000000',
    email: 'demo@mychamber.local',
    photoUrl: DEMO_DOCTOR_PHOTO_URL,
    languages: ['en', 'bn'],
    experienceYears: 14,
    defaultLocale: 'en',
    theme: {
      preset: 'teal',
      showTestimonials: false,
    },
    assistantPermissions: {
      canViewCash: true,
      canViewReports: false,
      canViewPrivateNotes: false,
      canCapturePrescription: true,
    },
    lateSkipOffset: 2,
    plan: 'demo',
    status: 'active',
    createdAt: thirtyDaysAgoIso,
    updatedAt: nowIso,
  };

  const memberships: Membership[] = [
    {
      id: 'mem-doctor',
      authUserId: 'doctor',
      doctorId: DEMO_DOCTOR_ID,
      role: 'doctor',
      name: 'Dr. Rafiqul Hasan (DEMO)',
      chamberIds: [
        DEMO_ALSHIFA_CHAMBER_ID,
        DEMO_CAREPLUS_CHAMBER_ID,
        DEMO_CUMILLA_CHAMBER_ID,
      ],
      active: true,
      createdAt: thirtyDaysAgoIso,
    },
    {
      id: 'mem-assistant-alshifa',
      authUserId: 'assistant-alshifa',
      doctorId: DEMO_DOCTOR_ID,
      role: 'assistant',
      name: 'Karim Uddin (Al-Shifa Desk)',
      chamberIds: [DEMO_ALSHIFA_CHAMBER_ID],
      active: true,
      createdAt: thirtyDaysAgoIso,
    },
    {
      id: 'mem-assistant-careplus',
      authUserId: 'assistant-careplus',
      doctorId: DEMO_DOCTOR_ID,
      role: 'assistant',
      name: 'Nusrat Jahan (CarePlus Desk)',
      chamberIds: [DEMO_CAREPLUS_CHAMBER_ID],
      active: true,
      createdAt: thirtyDaysAgoIso,
    },
  ];

  const chambers: Chamber[] = [
    {
      id: DEMO_ALSHIFA_CHAMBER_ID,
      doctorId: DEMO_DOCTOR_ID,
      slug: 'al-shifa-dhanmondi',
      name: {
        en: 'Al-Shifa Personal Chamber',
        bn: 'আল-শিফা পার্সোনাল চেম্বার',
      },
      area: {
        en: 'Dhanmondi, Dhaka',
        bn: 'ধানমন্ডি, ঢাকা',
      },
      address: {
        en: 'House 24, Road 6, Dhanmondi, Dhaka 1205',
        bn: 'বাড়ি ২৪, রোড ৬, ধানমন্ডি, ঢাকা ১২০৫',
      },
      mapUrl: 'https://maps.google.com/?q=Dhanmondi+Dhaka',
      geo: { lat: 23.7461, lng: 90.3742 },
      contactPhone: '01700000011',
      bookingMode: 'full',
      fees: {
        new: 1000,
        followUp: 600,
        report: 0,
      },
      followUpDays: 14,
      reportFreeDays: 7,
      avgConsultMinutes: 10,
      lateSkipOffset: 2,
      active: true,
    },
    {
      id: DEMO_CAREPLUS_CHAMBER_ID,
      doctorId: DEMO_DOCTOR_ID,
      slug: 'careplus-uttara',
      name: {
        en: 'CarePlus Diagnostic Centre',
        bn: 'কেয়ারপ্লাস ডায়াগনস্টিক সেন্টার',
      },
      area: {
        en: 'Uttara, Dhaka',
        bn: 'উত্তরা, ঢাকা',
      },
      address: {
        en: 'Plot 12, Sector 7, Uttara, Dhaka 1230',
        bn: 'প্লট ১২, সেক্টর ৭, উত্তরা, ঢাকা ১২৩০',
      },
      mapUrl: 'https://maps.google.com/?q=Uttara+Sector+7+Dhaka',
      geo: { lat: 23.8698, lng: 90.3984 },
      contactPhone: '01700000022',
      bookingMode: 'quota',
      fees: {
        new: 1200,
        followUp: 700,
        report: 0,
      },
      followUpDays: 14,
      reportFreeDays: 7,
      avgConsultMinutes: 8,
      lateSkipOffset: 2,
      active: true,
    },
    {
      id: DEMO_CUMILLA_CHAMBER_ID,
      doctorId: DEMO_DOCTOR_ID,
      slug: 'cumilla-medical-camp',
      name: {
        en: 'Cumilla Medical Camp',
        bn: 'কুমিল্লা মেডিকেল ক্যাম্প',
      },
      area: {
        en: 'Kandirpar, Cumilla',
        bn: 'কান্দিরপাড়, কুমিল্লা',
      },
      address: {
        en: 'Central Medical Plaza, Kandirpar, Cumilla 3500',
        bn: 'সেন্ট্রাল মেডিকেল প্লাজা, কান্দিরপাড়, কুমিল্লা ৩৫০০',
      },
      mapUrl: 'https://maps.google.com/?q=Kandirpar+Cumilla',
      geo: { lat: 23.4607, lng: 91.1809 },
      contactPhone: '01700000033',
      bookingMode: 'info_only',
      fees: {
        new: 800,
        followUp: 500,
        report: 0,
      },
      followUpDays: 30,
      reportFreeDays: 7,
      avgConsultMinutes: 10,
      lateSkipOffset: 2,
      active: true,
    },
  ];

  const scheduleRules: ScheduleRule[] = [
    // Al-Shifa: Sat (6), Mon (1), Wed (3) 17:00 - 21:00
    {
      id: 'rule-alshifa-sat',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      weekday: 6,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '17:00',
      endTime: '21:00',
      onlineCapacity: 20,
      walkInCapacity: 10,
      active: true,
    },
    {
      id: 'rule-alshifa-mon',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      weekday: 1,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '17:00',
      endTime: '21:00',
      onlineCapacity: 20,
      walkInCapacity: 10,
      active: true,
    },
    {
      id: 'rule-alshifa-wed',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      weekday: 3,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '17:00',
      endTime: '21:00',
      onlineCapacity: 20,
      walkInCapacity: 10,
      active: true,
    },
    // CarePlus: Sun (0), Tue (2) 16:00 - 19:00 (quota only)
    {
      id: 'rule-careplus-sun',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_CAREPLUS_CHAMBER_ID,
      weekday: 0,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '16:00',
      endTime: '19:00',
      onlineCapacity: 10,
      walkInCapacity: 0,
      active: true,
    },
    {
      id: 'rule-careplus-tue',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_CAREPLUS_CHAMBER_ID,
      weekday: 2,
      weekOfMonth: 'all',
      biweeklyParity: 'every',
      startTime: '16:00',
      endTime: '19:00',
      onlineCapacity: 10,
      walkInCapacity: 0,
      active: true,
    },
    // Cumilla: 1st Friday (5) 10:00 - 14:00 (info_only)
    {
      id: 'rule-cumilla-fri-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_CUMILLA_CHAMBER_ID,
      weekday: 5,
      weekOfMonth: 1,
      biweeklyParity: 'every',
      startTime: '10:00',
      endTime: '14:00',
      onlineCapacity: 0,
      walkInCapacity: 0,
      active: true,
    },
  ];

  const contents: ContentItem[] = [
    // 6 bilingual services
    {
      id: 'cnt-srv-1',
      doctorId: DEMO_DOCTOR_ID,
      type: 'service',
      slug: 'hypertension-bp-care',
      title: {
        en: 'Hypertension & Blood Pressure Management',
        bn: 'উচ্চ রক্তচাপ ও ব্লাড প্রেশার চিকিৎসা',
      },
      body: {
        en: 'Structured evaluation of essential and secondary hypertension, ambulatory BP trends, kidney protection, and long-term medication review.',
        bn: 'উচ্চ রক্তচাপের কারণ নির্ণয়, প্রেশারের ধারাবাহিক পর্যবেক্ষণ, কিডনি সুরক্ষা ও দীর্ঘমেয়াদি ওষুধ সমন্বয়।',
      },
      sortOrder: 1,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-srv-2',
      doctorId: DEMO_DOCTOR_ID,
      type: 'service',
      slug: 'chest-pain-cardiac-screening',
      title: {
        en: 'Chest Pain & Cardiac Risk Assessment',
        bn: 'বুক ব্যথা ও হৃদরোগ ঝুঁকি মূল্যায়ন',
      },
      body: {
        en: 'Clinical assessment for chest discomfort, palpitations, shortness of breath, ECG interpretation, and preventive lipid management.',
        bn: 'বুক ব্যথা, বুক ধড়ফড়, শ্বাসকষ্টের ক্লিনিক্যাল মূল্যায়ন, ইসিজি বিশ্লেষণ এবং কোলেস্টেরল নিয়ন্ত্রণ।',
      },
      sortOrder: 2,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-srv-3',
      doctorId: DEMO_DOCTOR_ID,
      type: 'service',
      slug: 'diabetes-metabolic-care',
      title: {
        en: 'Diabetes & Metabolic Care',
        bn: 'ডায়াবেটিস ও মেটাবলিক রোগ ব্যবস্থাপনা',
      },
      body: {
        en: 'Type 2 diabetes follow-up, HbA1c targets, nutrition counseling, and cardiovascular risk reduction for adults.',
        bn: 'টাইপ-২ ডায়াবেটিস নিয়ন্ত্রণ, এইচবিএ১সি লক্ষ্যমাত্রা নির্ধারণ, খাদ্যাভ্যাস পরামর্শ ও হৃদরোগ প্রতিরোধ।',
      },
      sortOrder: 3,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-srv-4',
      doctorId: DEMO_DOCTOR_ID,
      type: 'service',
      slug: 'ecg-echo-report-review',
      title: {
        en: 'ECG, Echo & Lab Report Consultation',
        bn: 'ইসিজি, ইকো ও ল্যাব রিপোর্ট পর্যালোচনা',
      },
      body: {
        en: 'Focused review of ECG, echocardiogram, lipid profile, thyroid, and routine blood work with clear follow-up instructions.',
        bn: 'ইসিজি, ইকোকার্ডিওগ্রাম, লিপিড প্রোফাইল, থাইরয়েড ও রক্তের রিপোর্ট বিশ্লেষণ এবং পরবর্তী করণীয় নির্দেশনা।',
      },
      sortOrder: 4,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-srv-5',
      doctorId: DEMO_DOCTOR_ID,
      type: 'service',
      slug: 'fever-general-medicine',
      title: {
        en: 'Fever & Adult Internal Medicine',
        bn: 'জ্বর ও প্রাপ্তবয়স্ক সাধারণ মেডিসিন',
      },
      body: {
        en: 'Diagnostic workup for persistent fever, respiratory infections, gastric complaints, and thyroid or fatigue disorders.',
        bn: 'দীর্ঘস্থায়ী জ্বর, শ্বাসতন্ত্রের সংক্রমণ, গ্যাস্ট্রিক সমস্যা, থাইরয়েড ও দুর্বলতার কারণ নির্ণয় ও চিকিৎসা।',
      },
      sortOrder: 5,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-srv-6',
      doctorId: DEMO_DOCTOR_ID,
      type: 'service',
      slug: 'preventive-heart-checkup',
      title: {
        en: 'Preventive Heart & Senior Checkup',
        bn: 'প্রতিরোধমূলক হৃদরোগ ও প্রবীণ স্বাস্থ্য পরীক্ষা',
      },
      body: {
        en: 'Annual medication reconciliation and cardiovascular screening designed for adults over 40 and senior family members.',
        bn: '৪০ বছরের বেশি বয়সী ও প্রবীণদের জন্য বাৎসরিক ওষুধ পর্যালোচনা এবং হৃদরোগ প্রতিরোধমূলক পরীক্ষা।',
      },
      sortOrder: 6,
      published: true,
      updatedAt: nowIso,
    },
    // 5 bilingual FAQs
    {
      id: 'cnt-faq-1',
      doctorId: DEMO_DOCTOR_ID,
      type: 'faq',
      slug: 'how-online-serial-works',
      title: {
        en: 'How does online serial booking work?',
        bn: 'অনলাইনে সিরিয়াল বুকিং কীভাবে কাজ করে?',
      },
      body: {
        en: 'Choose a chamber and open session, enter your patient details, verify with the 4-digit OTP, and receive a live tracking link for your serial number.',
        bn: 'চেম্বার ও তারিখ নির্বাচন করুন, রোগীর তথ্য দিন, ৪ সংখ্যার ওটিপি যাচাই করুন এবং লাইভ সিরিয়াল ট্র্যাকিং লিংক পান।',
      },
      sortOrder: 1,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-faq-2',
      doctorId: DEMO_DOCTOR_ID,
      type: 'faq',
      slug: 'follow-up-and-report-fee',
      title: {
        en: 'When do follow-up or free report fees apply?',
        bn: 'ফলো-আপ বা ফ্রি রিপোর্ট দেখানোর নিয়ম কী?',
      },
      body: {
        en: 'At Al-Shifa and CarePlus, report checks within 7 days of your last visit are free (0 BDT) and follow-up visits within 14 days qualify for the reduced follow-up fee.',
        bn: 'আল-শিফা ও কেয়ারপ্লাসে শেষ ভিজিটের ৭ দিনের মধ্যে রিপোর্ট দেখানো ফ্রি (০ টাকা) এবং ১৪ দিনের মধ্যে ফলো-আপ ভিজিটে নির্ধারিত কম ফি প্রযোজ্য।',
      },
      sortOrder: 2,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-faq-3',
      doctorId: DEMO_DOCTOR_ID,
      type: 'faq',
      slug: 'what-to-bring',
      title: {
        en: 'What should I bring to the chamber?',
        bn: 'চেম্বারে আসার সময় কী কী সাথে আনতে হবে?',
      },
      body: {
        en: 'Please bring previous prescriptions, recent diagnostic reports, and a list of current medicines. Arrive 15 minutes before your estimated serial window.',
        bn: 'পূর্বের প্রেসক্রিপশন, সাম্প্রতিক পরীক্ষার রিপোর্ট ও চলমান ওষুধের তালিকা সাথে আনুন এবং আনুমানিক সময়ের ১৫ মিনিট আগে উপস্থিত হন।',
      },
      sortOrder: 3,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-faq-4',
      doctorId: DEMO_DOCTOR_ID,
      type: 'faq',
      slug: 'live-serial-and-delay',
      title: {
        en: 'How accurate is the estimated wait time?',
        bn: 'আনুমানিক অপেক্ষার সময় কতটা নির্ভুল?',
      },
      body: {
        en: 'The live queue screen updates in real time as patients are seen, but consultation duration varies by clinical need. Always follow the current serial number.',
        bn: 'রোগী দেখার সাথে সাথে লাইভ সিরিয়াল আপডেট হয়, তবে রোগীর জটিলতা অনুযায়ী সময় কম-বেশি হতে পারে। অনুগ্রহ করে চলমান সিরিয়াল অনুসরণ করুন।',
      },
      sortOrder: 4,
      published: true,
      updatedAt: nowIso,
    },
    {
      id: 'cnt-faq-5',
      doctorId: DEMO_DOCTOR_ID,
      type: 'faq',
      slug: 'careplus-vs-alshifa',
      title: {
        en: 'Why are walk-in serials disabled at CarePlus Diagnostic?',
        bn: 'কেয়ারপ্লাস ডায়াগনস্টিকে অনলাইন ছাড়া ওয়াক-ইন সিরিয়াল নেই কেন?',
      },
      body: {
        en: 'CarePlus manages its own front desk for walk-in patients, so MyChamber reserves a dedicated online quota of 10 serials there while Al-Shifa handles both online and walk-in serials.',
        bn: 'কেয়ারপ্লাস ডায়াগনস্টিক নিজস্ব কাউন্টার থেকে ওয়াক-ইন সিরিয়াল দেয়; তাই সেখানে মাইচেম্বারে নির্দিষ্ট ১০টি অনলাইন কোটা থাকে। আল-শিফায় অনলাইন ও ওয়াক-ইন উভয়ই পরিচালিত হয়।',
      },
      sortOrder: 5,
      published: true,
      updatedAt: nowIso,
    },
    ...createDemoV2Contents(nowIso),
  ];

  // Multi-member family patients sharing 01711000001 + additional queue patients
  const patients: Patient[] = [
    {
      id: 'pat-0001',
      doctorId: DEMO_DOCTOR_ID,
      patientNo: 'PAT-0001',
      name: 'Mahmudul Karim',
      age: 52,
      gender: 'male',
      phone: '01711000001',
      lastVisitAt: tenDaysAgoIso,
      noShowCount: 0,
      createdAt: thirtyDaysAgoIso,
    },
    {
      id: 'pat-0002',
      doctorId: DEMO_DOCTOR_ID,
      patientNo: 'PAT-0002',
      name: 'Taslima Begum',
      age: 46,
      gender: 'female',
      phone: '01711000001',
      lastVisitAt: fourDaysAgoIso,
      noShowCount: 0,
      createdAt: thirtyDaysAgoIso,
    },
    {
      id: 'pat-0003',
      doctorId: DEMO_DOCTOR_ID,
      patientNo: 'PAT-0003',
      name: 'Shafiqul Islam',
      age: 58,
      gender: 'male',
      phone: '01711000002',
      lastVisitAt: nowIso,
      noShowCount: 0,
      createdAt: tenDaysAgoIso,
    },
    {
      id: 'pat-0004',
      doctorId: DEMO_DOCTOR_ID,
      patientNo: 'PAT-0004',
      name: 'Nazma Akter',
      age: 39,
      gender: 'female',
      phone: '01711000003',
      lastVisitAt: null,
      noShowCount: 0,
      createdAt: nowIso,
    },
    {
      id: 'pat-0005',
      doctorId: DEMO_DOCTOR_ID,
      patientNo: 'PAT-0005',
      name: 'Kamrul Hasan',
      age: 44,
      gender: 'male',
      phone: '01711000004',
      lastVisitAt: null,
      noShowCount: 0,
      createdAt: nowIso,
    },
    {
      id: 'pat-0006',
      doctorId: DEMO_DOCTOR_ID,
      patientNo: 'PAT-0006',
      name: 'Sabina Yasmin',
      age: 31,
      gender: 'female',
      phone: '01711000005',
      lastVisitAt: null,
      noShowCount: 0,
      createdAt: nowIso,
    },
  ];

  const todayAlshifaSessionId = `sess-alshifa-${todayStr}`;
  const tomorrowCareplusSessionId = `sess-careplus-${tomorrowStr}`;

  const sessions: Session[] = [
    {
      id: todayAlshifaSessionId,
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      date: todayStr,
      startTime: '17:00',
      endTime: '21:00',
      onlineCapacity: 20,
      walkInCapacity: 10,
      capacity: 30,
      onlineBooked: 3,
      walkInBooked: 3,
      booked: 6,
      lastSerial: 6,
      currentSerial: 2,
      delayMinutes: 0,
      status: 'open',
      expectedCash: 1600,
    },
    {
      id: tomorrowCareplusSessionId,
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_CAREPLUS_CHAMBER_ID,
      date: tomorrowStr,
      startTime: '16:00',
      endTime: '19:00',
      onlineCapacity: 10,
      walkInCapacity: 0,
      capacity: 10,
      onlineBooked: 0,
      walkInBooked: 0,
      booked: 0,
      lastSerial: 0,
      currentSerial: 0,
      delayMinutes: 0,
      status: 'open',
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'apt-demo-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientId: 'pat-0003',
      serial: 1,
      queueOrder: 100,
      trackingToken: 'DEMO-TRK-0001',
      idempotencyKey: 'seed-apt-1',
      source: 'online',
      visitType: 'new',
      status: 'done',
      patientSnapshot: {
        name: 'Shafiqul Islam',
        age: 58,
        gender: 'male',
        phone: '01711000002',
      },
      chiefComplaint: 'Elevated morning blood pressure',
      feeExpected: 1000,
      feePaid: 1000,
      privacyConsent: true,
      approvalStatus: 'approved',
      calledAt: nowIso,
      doneAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'apt-demo-2',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientId: 'pat-0004',
      serial: 2,
      queueOrder: 200,
      trackingToken: 'DEMO-TRK-0002',
      source: 'walk_in',
      visitType: 'new',
      status: 'in_consultation',
      patientSnapshot: {
        name: 'Nazma Akter',
        age: 39,
        gender: 'female',
        phone: '01711000003',
      },
      chiefComplaint: 'Intermittent palpitations for 1 week',
      feeExpected: 1000,
      feePaid: 0,
      privacyConsent: true,
      approvalStatus: 'approved',
      calledAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'apt-demo-3',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientId: 'pat-0001',
      serial: 3,
      queueOrder: 300,
      trackingToken: 'DEMO-TRK-0003',
      idempotencyKey: 'seed-apt-3',
      source: 'online',
      visitType: 'follow_up',
      status: 'arrived',
      patientSnapshot: {
        name: 'Mahmudul Karim',
        age: 52,
        gender: 'male',
        phone: '01711000001',
      },
      chiefComplaint: 'BP follow-up and medicine review',
      feeExpected: 600,
      feePaid: 600,
      privacyConsent: true,
      approvalStatus: 'approved',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'apt-demo-4',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientId: 'pat-0005',
      serial: 4,
      queueOrder: 650,
      trackingToken: 'DEMO-TRK-0004',
      source: 'walk_in',
      visitType: 'new',
      status: 'skipped',
      patientSnapshot: {
        name: 'Kamrul Hasan',
        age: 44,
        gender: 'male',
        phone: '01711000004',
      },
      chiefComplaint: 'Fatigue and fasting glucose check',
      feeExpected: 1000,
      feePaid: 0,
      privacyConsent: true,
      approvalStatus: 'approved',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'apt-demo-5',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientId: 'pat-0002',
      serial: 5,
      queueOrder: 500,
      trackingToken: 'DEMO-TRK-0005',
      idempotencyKey: 'seed-apt-5',
      source: 'online',
      visitType: 'report',
      status: 'booked',
      patientSnapshot: {
        name: 'Taslima Begum',
        age: 46,
        gender: 'female',
        phone: '01711000001',
      },
      chiefComplaint: 'ECG and lipid profile report review',
      feeExpected: 0,
      feePaid: 0,
      privacyConsent: true,
      approvalStatus: 'approved',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'apt-demo-6',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientId: 'pat-0006',
      serial: 6,
      queueOrder: 600,
      trackingToken: 'DEMO-TRK-0006',
      source: 'phone',
      visitType: 'new',
      status: 'booked',
      patientSnapshot: {
        name: 'Sabina Yasmin',
        age: 31,
        gender: 'female',
        phone: '01711000005',
      },
      chiefComplaint: 'Persistent evening fever',
      feeExpected: 1000,
      feePaid: 0,
      privacyConsent: true,
      approvalStatus: 'approved',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const visits: Visit[] = [
    {
      id: 'vis-past-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      patientId: 'pat-0001',
      appointmentId: 'apt-past-1',
      visitType: 'new',
      doctorNote: 'BP 150/94 mmHg. Started low-dose ARB; recheck in 2 weeks.',
      followUpDate: formatYyyyMmDd(addDays(now, 4)),
      createdAt: tenDaysAgoIso,
    },
    {
      id: 'vis-past-2',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      patientId: 'pat-0002',
      appointmentId: 'apt-past-2',
      visitType: 'new',
      doctorNote: 'Ordered resting ECG and fasting lipid profile.',
      followUpDate: todayStr,
      createdAt: fourDaysAgoIso,
    },
    {
      id: 'vis-today-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      patientId: 'pat-0003',
      appointmentId: 'apt-demo-1',
      visitType: 'new',
      doctorNote: 'BP 142/88 mmHg. Advised salt restriction and home BP log.',
      followUpDate: formatYyyyMmDd(addDays(now, 14)),
      createdAt: nowIso,
    },
  ];

  const payments: Payment[] = [
    {
      id: 'pay-past-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: 'sess-past-1',
      appointmentId: 'apt-past-1',
      amount: 1000,
      visitType: 'new',
      discountAmount: 0,
      receivedBy: 'assistant-alshifa',
      createdAt: tenDaysAgoIso,
    },
    {
      id: 'pay-past-2',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: 'sess-past-2',
      appointmentId: 'apt-past-2',
      amount: 1000,
      visitType: 'new',
      discountAmount: 0,
      receivedBy: 'assistant-alshifa',
      createdAt: fourDaysAgoIso,
    },
    {
      id: 'pay-today-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      appointmentId: 'apt-demo-1',
      amount: 1000,
      visitType: 'new',
      discountAmount: 0,
      receivedBy: 'assistant-alshifa',
      createdAt: nowIso,
    },
    {
      id: 'pay-today-3',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      appointmentId: 'apt-demo-3',
      amount: 600,
      visitType: 'follow_up',
      discountAmount: 0,
      receivedBy: 'assistant-alshifa',
      createdAt: nowIso,
    },
  ];

  const notifications: Notification[] = [
    {
      id: 'ntf-seed-1',
      doctorId: DEMO_DOCTOR_ID,
      appointmentId: 'apt-demo-3',
      channel: 'sms',
      recipientPhone: '01711000001',
      template: 'booking_confirmed',
      message: `Serial #3 confirmed at Al-Shifa Personal Chamber on ${todayStr} (5:00 PM). Track: /booking/DEMO-TRK-0003`,
      sendAt: nowIso,
      status: 'sent',
      attempts: 1,
      createdAt: nowIso,
    },
  ];

  const doorRequests: DoorRequest[] = [
    {
      id: 'door-demo-1',
      doctorId: DEMO_DOCTOR_ID,
      chamberId: DEMO_ALSHIFA_CHAMBER_ID,
      sessionId: todayAlshifaSessionId,
      patientName: 'Farhana Akter',
      age: 34,
      gender: 'female',
      phone: '01711000088',
      visitType: 'new',
      chiefComplaint: 'Walk-in checkup for persistent dizziness',
      privacyConsent: true,
      status: 'pending_door',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return {
    version: 1,
    doctors: [doctor],
    memberships,
    chambers,
    scheduleRules,
    scheduleExceptions: [],
    holidays: [],
    sessions,
    patients,
    appointments,
    doorRequests,
    visits,
    payments,
    reports: [],
    contents,
    notifications,
    auditLogs: [],
    otpChallenges: [],
    undoSnapshots: [],
  };
}
