# Where the hills come from

`budapest-hills.json` and `batorove-kosihy-hills.json` in this folder hold the height of the ground every 40 metres. They are made by
`tools/map/hills.py` from the open [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/),
which ask for this credit:

> Europe terrain data produced using Copernicus data and information funded by the European Union -
> EU-DEM layers.

> Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.

The heights are smoothed and rounded, and lowered where the source shows roofs instead of ground.
They are kept apart from the maps, which are under another licence.
