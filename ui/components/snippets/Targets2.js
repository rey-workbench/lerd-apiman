(() => {
  window.UI = window.UI || {};
  const q = (v) => JSON.stringify(String(v ?? ''));
  const hdrLines = (h, fmt) => Object.entries(h).map(([k, v]) => fmt(k, v)).join('\n');

  Object.assign(window.UI.SnippetTargets, {
    java: ({ url, method, headers, body }) => `var client = HttpClient.newHttpClient();\nvar req = HttpRequest.newBuilder(URI.create(${q(url)}))\n${hdrLines(headers, (k, v) => `  .header(${q(k)}, ${q(v)})`)}\n  .method(${q(method)}, ${body ? `HttpRequest.BodyPublishers.ofString(${q(body)})` : 'HttpRequest.BodyPublishers.noBody()'})\n  .build();\nvar res = client.send(req, HttpResponse.BodyHandlers.ofString());`,
    kotlin: ({ url, method, headers, body }) => `val client = OkHttpClient()\nval req = Request.Builder().url(${q(url)})\n${hdrLines(headers, (k, v) => `  .addHeader(${q(k)}, ${q(v)})`)}\n  .method(${q(method)}, ${body ? `${q(body)}.toRequestBody()` : 'null'})\n  .build()\nval res = client.newCall(req).execute()`,
    csharp: ({ url, method, headers, body }) => `using var client = new HttpClient();\nusing var req = new HttpRequestMessage(new HttpMethod(${q(method)}), ${q(url)});\n${hdrLines(headers, (k, v) => `req.Headers.TryAddWithoutValidation(${q(k)}, ${q(v)});`)}\n${body ? `req.Content = new StringContent(${q(body)});\n` : ''}var res = await client.SendAsync(req);`,
    swift: ({ url, method, headers, body }) => `var req = URLRequest(url: URL(string: ${q(url)})!)\nreq.httpMethod = ${q(method)}\n${hdrLines(headers, (k, v) => `req.setValue(${q(v)}, forHTTPHeaderField: ${q(k)})`)}\n${body ? `req.httpBody = ${q(body)}.data(using: .utf8)\n` : ''}let (data, _) = try await URLSession.shared.data(for: req)`,
    elixir: ({ url, method, headers, body }) => `Req.request!(method: :${method.toLowerCase()}, url: ${q(url)}, headers: ${JSON.stringify(Object.entries(headers))}${body ? `, body: ${q(body)}` : ''})`,
    httpie: ({ url, method, headers, body }) => `http ${method} ${q(url)}${Object.entries(headers).map(([k, v]) => ` ${q(`${k}:${v}`)}`).join('')}${body ? ` <<< ${q(body)}` : ''}`,
    wget: ({ url, method, headers, body }) => `wget --method=${method} -qO- ${Object.entries(headers).map(([k, v]) => `--header=${q(`${k}: ${v}`)}`).join(' ')} ${body ? `--body-data=${q(body)} ` : ''}${q(url)}`,
    powershell: ({ url, method, headers, body }) => `Invoke-RestMethod -Method ${method} -Uri ${q(url)}${Object.keys(headers).length ? ` -Headers @{ ${Object.entries(headers).map(([k, v]) => `${q(k)}=${q(v)}`).join('; ')} }` : ''}${body ? ` -Body ${q(body)}` : ''}`,
    c_libcurl: ({ url, method, headers, body }) => `CURL *curl = curl_easy_init();\ncurl_easy_setopt(curl, CURLOPT_CUSTOMREQUEST, ${q(method)});\ncurl_easy_setopt(curl, CURLOPT_URL, ${q(url)});\n${body ? `curl_easy_setopt(curl, CURLOPT_POSTFIELDS, ${q(body)});\n` : ''}curl_easy_perform(curl);`,
    zig: ({ url, method }) => `var client = std.http.Client{ .allocator = allocator };\ndefer client.deinit();\n_ = try client.fetch(.{ .method = .${method}, .location = .{ .url = ${q(url)} } });`
  });
})();