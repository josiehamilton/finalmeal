// Reads the newest sign-in code for EMAIL from the local inbox (Mailpit) into output.code.
// Maestro scripts can't run shell commands, so this repeats the query that
// scripts/mailpit-code.mjs makes (same search, same six-digit match); keep the two in step.
var address = String(EMAIL).trim().toLowerCase();
var url =
  'http://127.0.0.1:54324/api/v1/search?limit=1&query=' + encodeURIComponent('to:' + address);
var code = null;
function wait(ms) {
  var end = Date.now() + ms;
  while (Date.now() < end) {} // Maestro scripts have no sleep
}
for (var attempt = 0; attempt < 15 && !code; attempt++) {
  var response = http.get(url);
  var body = response.ok ? json(response.body) : {};
  var snippet = body.messages && body.messages[0] ? body.messages[0].Snippet : '';
  var match = /(?:^|\D)(\d{6})(?:\D|$)/.exec(snippet || '');
  if (match) code = match[1];
  else wait(1000);
}
if (!code) throw new Error('No sign-in code arrived for ' + address);
output.code = code;
