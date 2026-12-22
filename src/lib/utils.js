import numeral from "numeral";

function formatPrice(value) {
  // numeral shows a missing value as 0
  if (value == null || Number.isNaN(value)) return "";
  // http://numeraljs.com/
  if (value < 1e6) {
    return numeral(value).format("0a");
  } else {
    return numeral(value).format("0.0a");
  }
}

function shortFormatter(cell) {
  return formatPrice(cell.getValue());
}

// the share of search results that were read, which is more than 1 if the
// screenshots have more rows than the search reported
function formatPercent(value) {
  if (value == null) return "";
  return value > 1 ? ">100%" : `${Math.round(value * 100)}%`;
}

function percentFormatter(cell) {
  return formatPercent(cell.getValue());
}

// when the response was last updated, in the time zone of the visitor
function lastModified(response) {
  const value = response.headers.get("last-modified");
  return value ? new Date(value).toLocaleString() : null;
}

export {
  formatPercent,
  formatPrice,
  lastModified,
  percentFormatter,
  shortFormatter,
};
