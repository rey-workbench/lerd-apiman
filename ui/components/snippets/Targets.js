(() => {
  window.UI = window.UI || {};
  const q = (v) => JSON.stringify(String(v ?? ''));
  const hdrLines = (h, fmt) => Object.entries(h).map(([k, v]) => fmt(k, v)).join('\n');

  window.UI.SnippetTargets = {
    go: ({ url, method, headers, body }) => `package main\n\nimport (\n\t"net/http"\n\t"strings"\n)\n\nfunc main() {\n\treq, _ := http.NewRequest(${q(method)}, ${q(url)}, ${body ? `strings.NewReader(${q(body)})` : 'nil'})\n${hdrLines(headers, (k, v) => `\treq.Header.Set(${q(k)}, ${q(v)})`)}\n\tresp, _ := http.DefaultClient.Do(req)\n\tdefer resp.Body.Close()\n}`,
    rust: ({ url, method, headers, body }) => `let client = reqwest::Client::new();\nlet res = client.${method.toLowerCase()}(${q(url)})\n${hdrLines(headers, (k, v) => `    .header(${q(k)}, ${q(v)})`)}${body ? `\n    .body(${q(body)})` : ''}\n    .send()\n    .await?;`,
    python_requests: ({ url, method, headers, body }) => `import requests\n\nres = requests.request(${q(method)}, ${q(url)}${Object.keys(headers).length ? `, headers=${JSON.stringify(headers)}` : ''}${body ? `, data=${q(body)}` : ''})\nprint(res.status_code, res.text)`,
    python_httpx: ({ url, method, headers, body }) => `import httpx\n\nres = httpx.request(${q(method)}, ${q(url)}${Object.keys(headers).length ? `, headers=${JSON.stringify(headers)}` : ''}${body ? `, content=${q(body)}` : ''})\nprint(res.status_code, res.text)`,
    dart_http: ({ url, method, headers, body }) => `import 'package:http/http.dart' as http;\n\nfinal req = http.Request(${q(method)}, Uri.parse(${q(url)}))\n${Object.keys(headers).length ? `  ..headers.addAll(${JSON.stringify(headers)})\n` : ''}${body ? `  ..body = ${q(body)}\n` : ''};\nfinal res = await req.send();`,
    dart_dio: ({ url, method, headers, body }) => `import 'package:dio/dio.dart';\n\nfinal res = await Dio().request(${q(url)},\n  options: Options(method: ${q(method)}, headers: ${JSON.stringify(headers)}),\n${body ? `  data: ${q(body)},\n` : ''});`,
    php_curl: ({ url, method, headers, body }) => `$ch = curl_init(${q(url)});\ncurl_setopt_array($ch, [\n  CURLOPT_CUSTOMREQUEST => ${q(method)},\n  CURLOPT_RETURNTRANSFER => true,\n${Object.keys(headers).length ? `  CURLOPT_HTTPHEADER => [${Object.entries(headers).map(([k, v]) => q(`${k}: ${v}`)).join(', ')}],\n` : ''}${body ? `  CURLOPT_POSTFIELDS => ${q(body)},\n` : ''}]);\n$res = curl_exec($ch);`,
    php_guzzle: ({ url, method, headers, body }) => `$client = new \\GuzzleHttp\\Client();\n$res = $client->request(${q(method)}, ${q(url)}, [\n  'headers' => ${JSON.stringify(headers)},\n${body ? `  'body' => ${q(body)},\n` : ''}]);`,
    ruby: ({ url, method, headers, body }) => `require 'net/http'\nuri = URI(${q(url)})\nreq = Net::HTTP::${method[0] + method.slice(1).toLowerCase()}.new(uri)\n${hdrLines(headers, (k, v) => `req[${q(k)}] = ${q(v)}`)}\n${body ? `req.body = ${q(body)}\n` : ''}res = Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == 'https') { |h| h.request(req) }`,
    axios: ({ url, method, headers, body }) => `import axios from 'axios';\n\nconst { data } = await axios({\n  method: ${q(method.toLowerCase())},\n  url: ${q(url)},\n${Object.keys(headers).length ? `  headers: ${JSON.stringify(headers)},\n` : ''}${body ? `  data: ${q(body)},\n` : ''}});`,
    deno: ({ url, method, headers, body }) => `const res = await fetch(${q(url)}, {\n  method: ${q(method)},\n  headers: ${JSON.stringify(headers)},\n${body ? `  body: ${q(body)},\n` : ''}});\nconsole.log(await res.text());`,
    bun: ({ url, method, headers, body }) => `const res = await fetch(${q(url)}, {\n  method: ${q(method)},\n  headers: ${JSON.stringify(headers)},\n${body ? `  body: ${q(body)},\n` : ''}});\nconsole.log(await res.json());`
  };
})();