// The topic bank: the kind of topics asked in Indian campus placement GDs.

export type TopicCategory = 'tech' | 'business' | 'social' | 'abstract'

export interface Topic {
  title: string
  category: TopicCategory
}

export const CATEGORY_LABELS: Record<TopicCategory, string> = {
  tech: 'Technology',
  business: 'Business',
  social: 'Social',
  abstract: 'Abstract',
}

export const TOPICS: Topic[] = [
  { category: 'tech', title: 'AI will create more jobs than it destroys' },
  { category: 'tech', title: 'Should coding be compulsory in Indian schools?' },
  { category: 'tech', title: 'Work from home vs work from office: what should Indian IT companies choose?' },
  { category: 'tech', title: 'Electric vehicles in India: hype or the real future?' },
  { category: 'tech', title: 'Cryptocurrency: the future of money or a bubble?' },
  { category: 'tech', title: 'Data privacy vs national security: where should India draw the line?' },
  { category: 'tech', title: 'UPI and digital payments: who gains and who is left behind?' },
  { category: 'tech', title: 'Is AI-generated art real art?' },

  { category: 'business', title: 'Startup or MNC: where should a fresher begin their career?' },
  { category: 'business', title: 'Is the gig economy good for India?' },
  { category: 'business', title: 'Make in India: success story or slogan?' },
  { category: 'business', title: 'Should Indian companies move to a four-day work week?' },
  { category: 'business', title: 'Quick commerce: convenience or a threat to kirana stores?' },
  { category: 'business', title: 'Is an MBA still worth it?' },
  { category: 'business', title: 'Are mass layoffs a necessary evil for tech companies?' },
  { category: 'business', title: 'Do celebrity endorsements still sell products?' },

  { category: 'social', title: 'Is social media doing more harm than good to young people?' },
  { category: 'social', title: 'Should voting be made compulsory in India?' },
  { category: 'social', title: 'Coaching culture: helping students or hurting them?' },
  { category: 'social', title: 'Online learning vs classroom learning' },
  { category: 'social', title: 'Brain drain: should India be worried?' },
  { category: 'social', title: 'Is cricket overshadowing other sports in India?' },
  { category: 'social', title: 'Should there be quotas for women in company boards?' },
  { category: 'social', title: 'Are degrees losing value compared to skills?' },

  { category: 'abstract', title: 'Zero' },
  { category: 'abstract', title: 'Red vs blue' },
  { category: 'abstract', title: 'A blank sheet of paper' },
  { category: 'abstract', title: 'Silence speaks louder than words' },
  { category: 'abstract', title: 'Failure is the stepping stone to success' },
  { category: 'abstract', title: 'Change is the only constant' },
  { category: 'abstract', title: 'Mirrors' },
  { category: 'abstract', title: 'Black and white' },
]

export function randomTopic(random: () => number = Math.random): Topic {
  return TOPICS[Math.floor(random() * TOPICS.length)]
}
