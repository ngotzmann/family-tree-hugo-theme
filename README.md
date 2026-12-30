# family-tree-hugo-theme

Hugo theme for a family tree with sources. Builds one self-contained page that includes:

- a whiteboard of the whole tree;
- an hourglass focus view per person;
- surname lines and PNG export;
- a profile per person, generated from typed facts and showing evidence markers.

Living people are hidden by default.

## Requirements

- Hugo

## Install

The theme name is the folder name, `family-tree-hugo-theme`. Put the theme in the site's `themes/` folder, either as a git submodule or as a plain clone:

```bash
cd <your-site>
git submodule add <theme-repo-url> themes/family-tree-hugo-theme
```

Then set it in the site's `hugo.toml`:

```toml
theme = "family-tree-hugo-theme"
```

## Data

The site folder holds the data in these files:

| File | Content |
|---|---|
| `data/persons/<id>.json` | one person: name, sex, `living`, typed `events[]` and `attributes[]`, `rels.parents[]` and `rels.spouses[]` with `certainty`, `summary[]`, `open[]`, each fact with `evidence[]` |
| `data/places/<id>.json` | names over time and the jurisdictions a place belonged to |
| `data/sources.json` | `{"sources": [...]}`: the source register that evidence refers to |
| `data/vocab.json` | `{"terms": {...}}`: labels for attribute values such as occupations |

`exampleSite/data/` uses every field the theme reads; start from there.

The theme checks the data while it builds. The build stops on:

- unknown relation ids;
- unknown evidence tiers;
- evidence that cites a source missing from `sources.json`;
- a missing `params.root`.

## Settings (`hugo.toml`)

| Key | Meaning |
|---|---|
| `title` | page title |
| `defaultContentLanguage` | `en` or `de` (labels in `i18n/`) |
| `params.root` | id of the root person, the starting point of the tree |
| `params.showLiving` | `false` (default) hides living people: neutral ids, no names, no details |
| `params.intro` | Markdown paragraph under the title |
| `params.lines.{me,pat,mat}` | `label`, `color` and `dark` of the line markers |
| `params.strands.<person-id>` | `label` or `hide` for a computed surname line |

Hiding living people only covers what the theme renders. A free-text quote, open question or summary that names a living person still shows. Check the built page before you share it.

## Example

`exampleSite/` holds an invented family. It covers:

- every evidence tier;
- a presumed link and a disputed link;
- a sibling on a side line;
- living people;
- places with jurisdiction history.

To build it, run this from the theme folder. The folder must be named `family-tree-hugo-theme`, because the example finds the theme through `themesDir = "../.."`.

```bash
hugo -s exampleSite
```

## Parts

- `layouts/index.html` and `layouts/partials/*`: the page, profiles, sources register, evidence balance, and the data checks that stop the build.
- `assets/js/model.js`: the family graph. Children, siblings, lines and the spread of doubt along presumed or disputed links are computed here.
- `assets/js/draw.js`: SVG drawing of the hourglass, the whole tree and the surname ladder.
- `assets/js/board.js`: pan and zoom.
- `assets/js/export.js`: PNG export.
- `assets/js/main.js`: routing, with the view state kept in the URL hash.

## Tests

The tests use only the Python standard library. Run one file at a time:

```bash
python3 -I tests/test_build.py            # needs hugo
python3 -I tests/test_no_private_data.py
```

## License

MIT
