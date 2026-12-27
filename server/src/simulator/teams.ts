import type { MatchRecord } from '../db/types.ts';

export interface SquadDefinition {
  teamA: string;
  teamAShort: string;
  teamAColor: string;
  teamABatters: string[];
  teamABowlers: string[];
  teamB: string;
  teamBShort: string;
  teamBColor: string;
  teamBBatters: string[];
  teamBBowlers: string[];
}

export const DEMO_SQUADS: SquadDefinition = {
  teamA: 'Mumbai Mavericks',
  teamAShort: 'MM',
  teamAColor: '#0ea5e9',
  teamABatters: [
    'Rohan Sharma',
    'Ishan Kulkarni',
    'Surya Desai',
    'Tilak Nair',
    'Hardik Patel',
    'Nehal Verma',
    'Tim David',
    'Piyush Rao',
    'Jasprit Menon',
    'Trent Joshi',
    'Akash Yadav',
  ],
  teamABowlers: [
    'Jasprit Menon',
    'Trent Joshi',
    'Hardik Patel',
    'Piyush Rao',
    'Akash Yadav',
  ],
  teamB: 'Bengaluru Blazers',
  teamBShort: 'BB',
  teamBColor: '#ef4444',
  teamBBatters: [
    'Virat Malhotra',
    'Faf du Plessis',
    'Rajat Bhatia',
    'Glenn Maxwell',
    'Dinesh Gowda',
    'Mahipal Singh',
    'Anuj Rawat',
    'Karn Sharma',
    'Mohammed Siraj',
    'Yash Dayal',
    'Lockie Patel',
  ],
  teamBBowlers: [
    'Mohammed Siraj',
    'Yash Dayal',
    'Lockie Patel',
    'Glenn Maxwell',
    'Karn Sharma',
  ],
};

export function createSeedMatches(): MatchRecord[] {
  const now = new Date();
  const plusHours = (h: number) => new Date(now.getTime() + h * 3600_000).toISOString();
  const minusHours = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();

  return [
    {
      matchId: 'demo',
      title: 'Mumbai Mavericks vs Bengaluru Blazers',
      series: 'Indian T20 Premier League · Match 42',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T20',
      teamA: DEMO_SQUADS.teamA,
      teamB: DEMO_SQUADS.teamB,
      teamAShort: DEMO_SQUADS.teamAShort,
      teamBShort: DEMO_SQUADS.teamBShort,
      teamAColor: DEMO_SQUADS.teamAColor,
      teamBColor: DEMO_SQUADS.teamBColor,
      status: 'live',
      innings: 1,
      maxOvers: 20,
      score: 0,
      wickets: 0,
      overs: 0,
      legalBalls: 0,
      target: null,
      firstInningsScore: null,
      firstInningsWickets: null,
      firstInningsOvers: null,
      resultText: null,
      tossText: 'Mumbai Mavericks won the toss and elected to bat first',
      startTime: minusHours(0.5),
      createdAt: minusHours(1),
    },
    {
      matchId: 'che-vs-kol',
      title: 'Chennai Kings vs Kolkata Knights',
      series: 'Indian T20 Premier League · Match 43',
      venue: 'M. A. Chidambaram Stadium, Chennai',
      format: 'T20',
      teamA: 'Chennai Kings',
      teamB: 'Kolkata Knights',
      teamAShort: 'CK',
      teamBShort: 'KK',
      teamAColor: '#f59e0b',
      teamBColor: '#8b5cf6',
      status: 'upcoming',
      innings: 1,
      maxOvers: 20,
      score: 0,
      wickets: 0,
      overs: 0,
      legalBalls: 0,
      target: null,
      firstInningsScore: null,
      firstInningsWickets: null,
      firstInningsOvers: null,
      resultText: null,
      tossText: 'Toss 30 minutes before start',
      startTime: plusHours(3.5),
      createdAt: minusHours(4),
    },
    {
      matchId: 'hyd-vs-jai',
      title: 'Hyderabad Chargers vs Jaipur Royals',
      series: 'Indian T20 Premier League · Match 44',
      venue: 'Rajiv Gandhi Stadium, Hyderabad',
      format: 'T20',
      teamA: 'Hyderabad Chargers',
      teamB: 'Jaipur Royals',
      teamAShort: 'HC',
      teamBShort: 'JR',
      teamAColor: '#f97316',
      teamBColor: '#ec4899',
      status: 'upcoming',
      innings: 1,
      maxOvers: 20,
      score: 0,
      wickets: 0,
      overs: 0,
      legalBalls: 0,
      target: null,
      firstInningsScore: null,
      firstInningsWickets: null,
      firstInningsOvers: null,
      resultText: null,
      tossText: 'Toss 30 minutes before start',
      startTime: plusHours(24),
      createdAt: minusHours(5),
    },
    {
      matchId: 'del-vs-guj',
      title: 'Delhi Capitals XI vs Gujarat Titans XI',
      series: 'Indian T20 Premier League · Match 41',
      venue: 'Arun Jaitley Stadium, New Delhi',
      format: 'T20',
      teamA: 'Delhi Capitals XI',
      teamB: 'Gujarat Titans XI',
      teamAShort: 'DC',
      teamBShort: 'GT',
      teamAColor: '#3b82f6',
      teamBColor: '#14b8a6',
      status: 'completed',
      innings: 2,
      maxOvers: 20,
      score: 184,
      wickets: 5,
      overs: 19.2,
      legalBalls: 116,
      target: 181,
      firstInningsScore: 180,
      firstInningsWickets: 7,
      firstInningsOvers: 20.0,
      resultText: 'Gujarat Titans XI won by 5 wickets (4 balls remaining)',
      tossText: 'Gujarat Titans XI won the toss and elected to bowl first',
      startTime: minusHours(18),
      createdAt: minusHours(20),
    },
    {
      matchId: 'luk-vs-pun',
      title: 'Lucknow Giants vs Punjab Warriors',
      series: 'Indian T20 Premier League · Match 40',
      venue: 'BRSABV Ekana Stadium, Lucknow',
      format: 'T20',
      teamA: 'Lucknow Giants',
      teamB: 'Punjab Warriors',
      teamAShort: 'LG',
      teamBShort: 'PW',
      teamAColor: '#06b6d4',
      teamBColor: '#dc2626',
      status: 'completed',
      innings: 2,
      maxOvers: 20,
      score: 168,
      wickets: 8,
      overs: 20.0,
      legalBalls: 120,
      target: 192,
      firstInningsScore: 191,
      firstInningsWickets: 4,
      firstInningsOvers: 20.0,
      resultText: 'Lucknow Giants won by 23 runs',
      tossText: 'Punjab Warriors won the toss and elected to bowl first',
      startTime: minusHours(42),
      createdAt: minusHours(44),
    },
  ];
}

export function getSquadForMatch(matchId: string, teamA: string, teamB: string): SquadDefinition {
  if (matchId === 'demo') return DEMO_SQUADS;
  const shortOf = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'TM';
  return {
    teamA,
    teamAShort: shortOf(teamA),
    teamAColor: '#0ea5e9',
    teamABatters: DEMO_SQUADS.teamABatters,
    teamABowlers: DEMO_SQUADS.teamABowlers,
    teamB,
    teamBShort: shortOf(teamB),
    teamBColor: '#ef4444',
    teamBBatters: DEMO_SQUADS.teamBBatters,
    teamBBowlers: DEMO_SQUADS.teamBBowlers,
  };
}
