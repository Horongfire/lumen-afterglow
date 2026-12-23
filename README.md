# Lumen, Night Bloom

Concept demo by Perigee Studio (https://perigee-one.vercel.app). Fictional artist, arena and prices.

Opens on an aerial photo of a full stadium. Hover and click a section on the photo, drop into the 3D seats, sit down and see a photo of the stage from that angle, then book.

The nine photos in `assets/` were generated from renders of this page's own 3D model (same camera), which is why the sections line up. If the overview camera or the bowl changes, the aerial has to be made again.
The engine in `venue/` is shared with the other Perigee ticketing demos.
This repo's `venue/engine.js` adds four small hooks the shared kit does not have yet: `freeTint`, `onMode`, `covered` and `flying`. Keep them when syncing the kit.
