/* SOBO TERMINAL public config. Nothing secret lives here.
   The Supabase "anon public" key is MEANT to be public; Row Level Security in supabase/schema.sql protects the data.
   NEVER paste the service_role key, a DB password or any secret into this file. */
window.SOBOT_CFG = {
  brand: 'SOBO TERMINAL',
  user: 'botAiMrMaru', gist: 'b3222c1434eb0b52e23655e89673c698', file: 'v',
  siteUrl: 'https://botaimrmaru.github.io/sobo-terminal/',
  /* Accounts (email + phone sign-up). Fill both after creating the Supabase project. Empty = accounts show "opening soon". */
  supabase: { url: 'https://yukjxklrberimmkaqvbd.supabase.co', anonKey: 'sb_publishable_9Ki-JG9mfdhJgW7Er2flOA_ogUkqEKJ' },
  /* Pricing is shown but nothing is charged: free during launch. No payment processor is connected. */
  pricing: { freeLaunch: true, monthly: 3333, yearly: 33330, currency: 'INR' },
  premium: { enabled: false, plan: '₹3,333 / month', alt: '₹33,330 / year', processor: 'none', ads: { enabled: false } }
};
