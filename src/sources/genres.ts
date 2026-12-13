export interface Genre { id: string; label: string; ia: string; cc: string }
export const GENRES: Genre[] = [
  { id: 'rock', label: 'רוק', ia: 'subject:rock', cc: 'rock' },
  { id: 'electronic', label: 'אלקטרוני', ia: '(subject:electronic OR subject:electronica)', cc: 'electronic' },
  { id: 'hiphop', label: 'היפ הופ', ia: '(subject:"hip hop" OR subject:hip-hop OR subject:hiphop)', cc: 'hip_hop' },
  { id: 'metal', label: 'מטאל', ia: 'subject:metal', cc: 'metal' },
  { id: 'punk', label: 'פאנק', ia: 'subject:punk', cc: 'punk' },
  { id: 'pop', label: 'פופ', ia: 'subject:pop', cc: 'pop' },
  { id: 'jazz', label: "ג'אז", ia: 'subject:jazz', cc: 'jazz' },
  { id: 'ambient', label: 'אמביינט', ia: 'subject:ambient', cc: 'ambient' },
];
