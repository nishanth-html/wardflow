# WardFlow: how many beds at the busiest moment?

A static website (HTML, CSS, JavaScript, no build step) that solves one real-world problem four ways.

**Problem:** a hospital ward admits and discharges patients. Each stay has an admit hour and a discharge hour. At the busiest moment, how many patients are in the ward at once? That number is how many beds are needed. The same counting problem appears in hotel rooms, call-centre staffing and servers handling requests. (In computer science this is the "peak overlap of intervals" / "minimum meeting rooms" problem.)

The site also takes the number of beds available and reports the first hour of the peak, the hours over capacity and the extra beds needed.

| Approach | Idea | Time | Space |
|---|---|---|---|
| Brute force | At every admission hour, count the stays that include it | O(n²) | O(1) |
| Greedy | Sort admissions and discharges, replay them in time order | O(n log n) | O(n) |
| Dynamic programming | Table of changes per hour, then a running total | O(n + T) | O(T) |
| Divide and conquer | Split the timeline in half, solve each half, keep the better | O(n log T) | O(n log T) worst |

n = number of stays, T = hours covered by the stays.

All four return the same peak and the same first hour, checked by `test.js` on thousands of random wards.

## Files
- `index.html`: page structure and content
- `style.css`: design
- `algorithms.js`: the four algorithms (the page displays this exact code)
- `app.js`: form validation, bed chart, tabs, side-by-side comparison
- `test.js`: checks all four agree (`node test.js`)

## Input rules
- One stay per line: `admit, discharge`, whole hours from 0 to 168 (one week)
- Discharge must be after admit; 2 to 60 stays
- Beds available: whole number from 1 to 200

## Run locally
Open `index.html` in a browser. To run the tests: `node test.js`.

## Deploy (GitHub Pages)
1. Create a public GitHub repository and upload these files.
2. Settings, Pages, Source: Deploy from a branch, branch `main`, folder `/ (root)`.
3. The site goes live at `https://<your-username>.github.io/<repo-name>/`.
