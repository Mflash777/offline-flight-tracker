# Test list for Friday 25 December 2026

The 20 flights are already downloaded in the browser pane inside the Claude app. Other browsers and your phone start empty.
Departures are gate times in New York time, from the Oslo and Hong Kong airport schedules on 24 December. Real takeoff is usually 10 to 20 minutes later. Flights can still be delayed or cancelled.
Flight times are the app's own estimates, not the airline's.

| Flight | Route | Leaves the gate | App's flight time |
|---|---|---|---|
| KE2004 | Hong Kong to Seoul (ICN) | Fri 12:45 AM | 2 h 55 min |
| CX838 | Hong Kong to Vancouver (YVR) | Fri 2:30 AM | 12 h 30 min |
| SQ893 | Hong Kong to Singapore (SIN) | Fri 2:45 AM | 3 h 30 min |
| QR180 | Oslo to Doha (DOH) | Fri 3:00 AM | 6 h 15 min |
| FJ392 | Hong Kong to Nadi (NAN) | Fri 3:10 AM | 10 h 5 min |
| SK4697 | Oslo to Gran Canaria Island (LPA) | Fri 3:10 AM | 5 h 15 min |
| SK4785 | Oslo to Reykjavík (KEF) | Fri 3:10 AM | 2 h 35 min |
| CX840 | Hong Kong to New York (JFK) | Fri 3:35 AM | 15 h 45 min |
| SK907 | Oslo to Newark (EWR) | Fri 4:45 AM | 7 h 25 min |
| DY370 | Oslo to Tromsø (TOS) | Fri 4:45 AM | 1 h 45 min |
| NZ080 | Hong Kong to Auckland (AKL) | Fri 4:50 AM | 11 h 15 min |
| SK4023 | Oslo to Stavanger (SVG) | Fri 5:25 AM | 0 h 50 min |
| QF128 | Hong Kong to Sydney (SYD) | Fri 6:25 AM | 9 h 10 min |
| CX882 | Hong Kong to Los Angeles (LAX) | Fri 6:50 AM | 14 h 10 min |
| TP763 | Oslo to Lisbon (LIS) | Fri 7:00 AM | 3 h 40 min |
| TG955 | Oslo to Bangkok (BKK) | Fri 7:20 AM | 10 h 40 min |
| EK160 | Oslo to Dubai (DXB) | Fri 8:00 AM | 6 h 30 min |
| AY100 | Hong Kong to Helsinki (HEL) | Fri 8:45 AM | 9 h 40 min |
| TK071 | Hong Kong to Istanbul (IST) | Fri 10:15 AM | 9 h 50 min |
| ET645 | Hong Kong to Addis Ababa (ADD) | Fri 10:55 AM | 10 h 0 min |

## Quick tests (any time)
- [ ] 1. Open **SK4023** (Oslo to Stavanger) and tap **We took off**. The time left should count down and "Estimated" should show.
- [ ] 2. Tap **In the air** and set it to 25 minutes ago. The plane should jump to about halfway.
- [ ] 3. Set it to 2 hours ago. It should say you should be in Stavanger.
- [ ] 4. Tap **In the air**, then **We haven't taken off yet**. Everything should go back to the start.
- [ ] 5. Open **CX882** (Hong Kong to Los Angeles). The line should cross the Pacific in one piece.
- [ ] 6. Open **CX840** (Hong Kong to New York). The line should pass near the North Pole.
- [ ] 7. Tap the globe button at the top right, drag and zoom the map, then try **Whole route** and **Follow plane**.
- [ ] 8. Go back to Flights and remove one. Only that one should go.

## Lookup mistakes (needs internet, scroll below the saved flights)
- [ ] 9. Flight **SK907**, going to **Los Angeles**. It should say the flight goes to Newark.
- [ ] 10. Flight **ZZ9999**, going to **JFK**. It should say no route was found.
- [ ] 11. Flight **BA771**, going to **LHR**. It will say Stockholm, but tomorrow it leaves from Oslo. The free data is wrong here. Tap Back, choose **Enter the airports myself**, and use Oslo (OSL) to London (LHR).

## Offline
- [ ] 12. Stop the app's server, reload the page, and open any flight. It should all still work.
- [ ] 13. Start a flight, close the tab, reopen it. The flight should still be running.

## Against the real plane (Friday)
- [ ] 14. Find **EK160** (gate 8:00 AM) or **TP763** (gate 7:00 AM) on a live tracking site. When it takes off, tap **We took off**, or set the real takeoff time later.
- [ ] 15. Compare an hour in, halfway and near landing. Write down the time left and the place each one shows.

## Expected differences, not bugs
- The line is the shortest path. Real flights bend around weather, wind and closed airspace.
- **AY100** will be far off: the shortest path crosses Russia, which Finnair avoids, so the real flight takes hours longer.
- Speed looks steady from takeoff because the climb is not modelled yet.

## If something fails
Write down the test number, the flight, and the exact message.
