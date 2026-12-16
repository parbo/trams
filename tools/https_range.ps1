param(
    [Parameter(Mandatory = $true)][string]$Uri,
    [Parameter(Mandatory = $true)][string]$Out,
    [long]$Start = -1,
    [long]$End = -1,
    [long]$Tail = 0,
    [string]$ExpectedETag = ""
)

# Use Windows/.NET's normal certificate chain validation. No certificate bypasses.
$ErrorActionPreference = 'Stop'
$downloadUri = [Uri]::new($Uri)
if ($downloadUri.Scheme -ne 'https' -or $downloadUri.Host -ne 'opengeodata.goteborg.se') {
    throw 'This acquisition helper accepts only the city open-geodata HTTPS host.'
}
$rangeText = if ($Tail -gt 0) { "bytes=-$Tail" } else { "bytes=$Start-$End" }
if (($Tail -le 0 -and ($Start -lt 0 -or $End -lt $Start)) -or $Tail -gt 67108864 -or ($End - $Start) -gt 67108864) {
    throw 'Invalid or excessive byte range.'
}
$client = [System.Net.Http.HttpClient]::new()
$client.Timeout = [TimeSpan]::FromSeconds(60)
$request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Get, $downloadUri)
$request.Headers.Range = [System.Net.Http.Headers.RangeHeaderValue]::Parse($rangeText)
$request.Headers.UserAgent.ParseAdd('trams-route-tools/0.1')
if ($ExpectedETag) { $request.Headers.TryAddWithoutValidation('If-Match', $ExpectedETag) | Out-Null }
try {
    $response = $client.SendAsync($request, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
    try {
        if ([int]$response.StatusCode -ne 206) { throw "Expected HTTP 206; got $([int]$response.StatusCode). No full archive was read." }
        $range = $response.Content.Headers.ContentRange
        if ($null -eq $range -or -not $range.HasLength -or -not $range.HasRange) { throw 'Missing Content-Range.' }
        $first = [long]$range.From
        $last = [long]$range.To
        $length = [long]$range.Length
        $expectedFirst = if ($Tail -gt 0) { [Math]::Max(0, $length - $Tail) } else { $Start }
        $expectedLast = if ($Tail -gt 0) { $length - 1 } else { $End }
        if ($first -ne $expectedFirst -or $last -ne $expectedLast -or ($last - $first + 1) -gt 67108864) { throw 'Unexpected Content-Range.' }
        $etag = if ($response.Headers.ETag) { $response.Headers.ETag.ToString() } else { '' }
        if ($ExpectedETag -and $etag -ne $ExpectedETag) { throw 'Archive ETag changed during acquisition.' }
        $bytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        if ($bytes.Length -ne ($last - $first + 1)) { throw 'Truncated range response.' }
        [IO.File]::WriteAllBytes($Out, $bytes)
        @{
            first = $first; last = $last; total = $length; etag = $etag
            last_modified = if ($response.Content.Headers.LastModified) { $response.Content.Headers.LastModified.ToString() } else { '' }
        } | ConvertTo-Json | Set-Content -LiteralPath "$Out.http.json" -Encoding utf8
    } finally { $response.Dispose() }
} finally { $request.Dispose(); $client.Dispose() }
