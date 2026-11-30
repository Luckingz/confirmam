export type LangCode = 'EN' | 'PCM' | 'YO' | 'HA' | 'IG';

export interface CopySet {
  needs_native_review: boolean;
  empty_desk: string;
  verdict_confirmed: string;
  verdict_consistent: string;
  verdict_flagged: string;
  verdict_duplicate: string;
  verdict_need_more: string;
  consistent_advice: string;
  duplicate_advice: string;
  flagged_advice: string;
  need_more_advice: string;
  confirmed_advice: string;
  pay_link_template: (amount: string, seller: string, url: string) => string;
}

export const STRINGS: Record<LangCode, CopySet> = {
  EN: {
    needs_native_review: false,
    empty_desk: 'Nothing on the desk yet. Drop a screenshot.',
    verdict_confirmed: 'Verified with Flutterwave or seller bank check.',
    verdict_consistent: 'Nothing looks edited. I cannot confirm the money reached you.',
    verdict_flagged: 'Discrepancy detected. Hold the goods.',
    verdict_duplicate: 'Same receipt reached two sellers. Hold the goods.',
    verdict_need_more: 'Screenshot incomplete or unreadable. Request a clearer receipt.',
    consistent_advice: 'Check your bank app, or send the buyer a link I can verify.',
    duplicate_advice: 'This exact receipt was already submitted to another seller on the desk.',
    flagged_advice: 'Do not release goods until funds appear directly in your bank app.',
    need_more_advice: 'Ask the buyer for a clearer receipt showing amount, recipient, time, and session ID.',
    confirmed_advice: 'Funds confirmed. Safe to release goods.',
    pay_link_template: (amount, seller, url) =>
      `Pay ${amount} to ${seller}: ${url}`,
  },
  PCM: {
    needs_native_review: false,
    empty_desk: 'Nothing dey table yet. Drop screenshot make we check am.',
    verdict_confirmed: 'Alert don land.',
    verdict_consistent: 'Receipt look clean, but I never confirm say money enter your account.',
    verdict_flagged: 'This one no clean. Hold your market.',
    verdict_duplicate: 'Same receipt, two sellers. Hold the goods.',
    verdict_need_more: 'Receipt no complete or e blur. Tell buyer send better one.',
    consistent_advice: 'Check your bank app first, or send buyer link wey I fit verify.',
    duplicate_advice: 'Person don already send this exact receipt give another seller before.',
    flagged_advice: 'No release goods until you see the alert inside your own bank app.',
    need_more_advice: 'Tell buyer make e send clear receipt wey show amount, name, time, and session ID.',
    confirmed_advice: 'Money don confirm. You fit release the goods.',
    pay_link_template: (amount, seller, url) =>
      `Abeg pay ${amount} give ${seller}: ${url}`,
  },
  YO: {
    needs_native_review: true,
    empty_desk: 'Ko si nkankan lori tabili sibẹ. Fi fọto ẹri isanwo silẹ.',
    verdict_confirmed: 'Isanwo ti fidi mulẹ.',
    verdict_consistent: 'Iwe-ẹri dabi ẹni pe o pe, ṣugbọn ko ti fidi mulẹ.',
    verdict_flagged: 'Aṣiṣe wa ninu iwe-ẹri yii. Da ọja duro.',
    verdict_duplicate: 'Iwe-ẹri kan naa ti lọ si ọdọ olutaja meji. Da ọja duro.',
    verdict_need_more: 'Fọto ko han kedere. Beere fun eyi ti o han gbangba.',
    consistent_advice: 'Ṣayẹwo app banki rẹ, tabi fi ọna asopọ isanwo ranṣẹ si olura.',
    duplicate_advice: 'Iwe-ẹri yii ti wa ni lilo tẹlẹ lọdọ olutaja miiran.',
    flagged_advice: 'Maṣe fi ọja silẹ titi o fi ri owo ninu akọọlẹ banki rẹ.',
    need_more_advice: 'Beere fun iwe-ẹri ti o ni iye owo, orukọ olugba, akoko, ati nọmba itọkasi.',
    confirmed_advice: 'Owo ti fidi mulẹ.',
    pay_link_template: (amount, seller, url) =>
      `San ${amount} fun ${seller}: ${url}`,
  },
  HA: {
    needs_native_review: true,
    empty_desk: 'Babu komai a kan tebur tukuna. Saka hoton rasit.',
    verdict_confirmed: 'An tabbatar da biyan kuɗi.',
    verdict_consistent: 'Rasit ɗin yayi kama da gaskiya, amma ba a tabbatar ba tukuna.',
    verdict_flagged: 'An sami matsala a wannan rasit. Riƙe kayanka.',
    verdict_duplicate: 'Rasit ɗaya ya isa ga masu siyarwa biyu. Riƙe kayan.',
    verdict_need_more: 'Hoton bai fito fili ba. Nemi wanda ya fi kyau.',
    consistent_advice: 'Duba manhajar bankinka, ko aika wa mai siye hanyar biya.',
    duplicate_advice: 'An riga an tura wannan rasit ga wani mai siyarwa.',
    flagged_advice: 'Kada ka saki kaya har sai ka ga kuɗin a asusun bankinka.',
    need_more_advice: 'Nemi cikakken rasit mai nuna adadin kuɗi, suna, lokaci, da lambar shaida.',
    confirmed_advice: 'An tabbatar da kuɗi.',
    pay_link_template: (amount, seller, url) =>
      `Biya ${amount} ga ${seller}: ${url}`,
  },
  IG: {
    needs_native_review: true,
    empty_desk: 'Ọ dịghị ihe dị na tebụl ugbu a. Tinye foto akwụkwọ ịkwụ ụgwọ.',
    verdict_confirmed: 'Ekwenyela ịkwụ ụgwọ.',
    verdict_consistent: 'Akwụkwọ a dị mma, mana ekwenyebeghị ya.',
    verdict_flagged: 'Nsogbu dị na akwụkwọ a. Jide ngwaahịa gị.',
    verdict_duplicate: 'Otu akwụkwọ ruru ndị na-ere ahịa abụọ. Jide ngwaahịa.',
    verdict_need_more: 'Foto adịghị edo anya. Rịọ maka nke doro anya.',
    consistent_advice: 'Lelee ngwa ụlọ akụ gị, ma ọ bụ zipụ njikọ ịkwụ ụgwọ.',
    duplicate_advice: 'Ezigalarị akwụkwọ a nye onye na-ere ahịa ọzọ.',
    flagged_advice: 'Enyela ngwaahịa ruo mgbe ị hụrụ ego na akaụntụ gị.',
    need_more_advice: 'Rịọ maka akwụkwọ zuru ezu na-egosi ego, aha, oge, na nọmba njirimara.',
    confirmed_advice: 'Ekwenyela ego.',
    pay_link_template: (amount, seller, url) =>
      `Kwụọ ${amount} nye ${seller}: ${url}`,
  },
};
