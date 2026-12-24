/** Petit réseau fictif : une ligne de jour, une ligne de nuit, une ligne sur réservation. */
export const gtfs = (over: Record<string, string> = {}): Record<string, string> => ({
  "agency.txt": "agency_id,agency_phone\n1,05.00.00.00.00\n",
  "routes.txt":
    "\ufeffroute_id,agency_id,route_short_name,route_long_name,route_color,route_text_color\n" +
    'R10,1,10,"Gare, ""Centre""",FFF000,FFFFFF\nR2,1,2,Campus,00525e,FFFFFF\nRN,1,N1,Nuit,,\n',
  "calendar.txt":
    "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n" +
    "S,1,1,1,1,1,0,0,20260105,20261231\nN,1,1,1,1,1,1,1,20260101,20261231\n",
  "calendar_dates.txt": "service_id,date,exception_type\nS,20260106,2\nS,20260110,1\n",
  "stops.txt":
    "stop_id,stop_name,stop_lat,stop_lon,parent_station\n" +
    "P,Gare,46.58,0.33,\nA1,Quai A,46.5800,0.3300,P\nA2,Quai B,46.5805,0.3302,P\n" +
    "B1,Église,46.59,0.34,\nB2,Eglise,46.5901,0.3401,\nB3,Église,46.70,0.50,\nC,Campus,46.60,0.35,\nD,Mairie,46.595,0.345,\n",
  "trips.txt":
    "route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n" +
    "R2,S,T1,Campus,0,SH\nR2,S,T2,Campus,0,SH\nRN,N,TN,,0,\nR10,S,T3,Loin,0,\n",
  "stop_times.txt":
    "trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,stop_headsign\n" +
    "T1,08:00:00,08:00:00,A1,1,0,\nT1,,,B1,2,0,\nT1,08:10:00,08:10:00,D,3,1,\nT1,08:20:00,08:20:00,C,4,0,\n" +
    "T2,09:00:00,09:00:00,A2,1,0,\nT2,09:05:00,09:05:00,B2,2,0,\nT2,09:20:00,09:20:00,C,4,0,\n" +
    "TN,24:30:00,24:30:00,A1,1,0,\nTN,25:00:00,25:00:00,C,2,0,\n" +
    "T3,10:00:00,10:00:00,B3,1,2,Via forêt\nT3,10:30:00,10:30:00,A1,2,0,\n",
  "shapes.txt": "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nSH,46.6,0.35,10\nSH,46.58,0.33,2\n",
  ...over,
});
