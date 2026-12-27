# Find the Baby look board

Source of the private Claude artifact "Find the Baby look board" for
[#14 Look-and-feel gallery artifact from the prior-art research](https://github.com/albion-house/lost-in-the-store/issues/14).
It shows every game, place and study from the
[prior-art survey](../find-the-baby-prior-art-survey.md) as a card. Each card
gives the year, 2D or true 3D, one idea worth borrowing and its source link.
A last section shows previews of the CC0 asset packs from the asset and
engine survey.

The images are not in this repository. They are third-party store art and
press previews, which the artifact carries as its own files under `img/`, so
`index.html` here shows broken images when opened locally. To rebuild the
images:

- Steam titles use `img/h_<appid>.jpg`, the store header, and
  `img/s_<appid>_<n>.jpg`, the first store screenshots. Fetch them from the
  Steam store API (`appdetails`, fields `header_image` and `screenshots`).
  Screenshot 2 of Dead Rising (427190) and of The Jackbox Party Pack (331670)
  were left out because they don't suit the board.
- Asset packs use `img/a_<name>.png`, each pack page's `og:image`.

Entries with no usable image show a titled card with the link instead.
