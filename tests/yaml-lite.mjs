// Minimal YAML reader for the subset used by Clash/Clash_merge.yaml and
// Clash/rules/*.yaml: block maps, block sequences, quoted scalars.
//
// It is not a general YAML parser on purpose. The tests only need the
// structure (which keys, which lists), so anything exotic would be a
// signal to look at the file by hand instead of trusting the reader.

function splitKeyValue(text) {

  const index = text.search(/:(?:\s|$)/);

  if (index === -1) {
    return null;
  }

  const key = text.slice(0, index).trim().replace(/^["']|["']$/g, "");

  const value = text.slice(index + 1).trim();

  return { key, value };

}


function scalar(value) {

  const trimmed = value.trim();

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }

  return trimmed;

}


export function parseYaml(text) {

  const lines = text

    .split(/\r?\n/)

    .map((line) => line.replace(/\t/g, "  "))

    .map((line) => {

      const indent = line.match(/^ */)[0].length;

      return {
        indent,
        text: line.trim()
      };

    })

    .filter((line) => line.text !== "" && !line.text.startsWith("#"));


  let cursor = 0;


  function parseBlock(indent) {

    if (
      cursor < lines.length &&
      lines[cursor].indent === indent &&
      lines[cursor].text.startsWith("-")
    ) {
      return parseSequence(indent);
    }

    return parseMap(indent);

  }


  function parseSequence(indent) {

    const items = [];

    while (
      cursor < lines.length &&
      lines[cursor].indent === indent &&
      lines[cursor].text.startsWith("-")
    ) {

      const itemText = lines[cursor].text.replace(/^-\s*/, "");

      const pair = splitKeyValue(itemText);

      const isMapItem =
        pair !== null &&
        !/^[a-z][a-z0-9+.-]*:\/\//i.test(itemText);

      cursor += 1;

      if (!isMapItem) {
        items.push(scalar(itemText));
        continue;
      }

      const map = {};

      if (pair.value === "") {
        map[pair.key] = parseBlock(indent + 2);
      } else {
        map[pair.key] = scalar(pair.value);
      }

      while (
        cursor < lines.length &&
        lines[cursor].indent === indent + 2 &&
        !lines[cursor].text.startsWith("-")
      ) {

        const child = splitKeyValue(lines[cursor].text);

        cursor += 1;

        if (!child) {
          continue;
        }

        if (child.value === "") {
          map[child.key] = parseBlock(indent + 4);
        } else {
          map[child.key] = scalar(child.value);
        }

      }

      items.push(map);

    }

    return items;

  }


  function parseMap(indent) {

    const map = {};

    while (cursor < lines.length && lines[cursor].indent === indent) {

      const pair = splitKeyValue(lines[cursor].text);

      cursor += 1;

      if (!pair) {
        continue;
      }

      if (pair.value !== "") {
        map[pair.key] = scalar(pair.value);
        continue;
      }

      if (cursor < lines.length && lines[cursor].indent > indent) {
        map[pair.key] = parseBlock(lines[cursor].indent);
      } else {
        map[pair.key] = null;
      }

    }

    return map;

  }


  return parseBlock(lines.length > 0 ? lines[0].indent : 0);

}
