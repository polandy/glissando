# Sourced by deploy/test-image-library.sh with its harness, while the library container runs, the
# fake Immich is up and the slideshow $id is shared by $token: the TV remote through Caddy
# (ADR-0031, docs/dev/tv_remote/END_TO_END.md). A session made on the public API is claimed and
# shown on the private one, its stream carries `show` unbuffered and its picture comes from Immich;
# a way B session's command reaches a TV with its stream open.

readonly JSON=(-H "Content-Type: application/json")
# TEST-NET-3, reserved for documentation: no private range, so no trusted proxy.
readonly PUBLIC_SUBNET=203.0.113.0/24

json_field() { # name: its string value in $WORK/body
	sed -n "s/.*\"$1\":\"\([A-Za-z0-9_-]*\)\".*/\1/p" "$WORK/body"
}

open_stream() { # path, file: the stream's events land in the file as they arrive
	local url
	url="http://127.0.0.1:$(port_of "$LIBRARY")$1"
	# The file exists before curl starts, so stream_carries can follow it at once.
	: >"$2"
	curl --silent --no-buffer --max-time "$WAIT_SECONDS" "$url" >>"$2" &
}

stream_carries() { # name, file, fixed string: passes once the stream has written the string
	if grep -F -q -m1 -- "$3" < <(timeout "$WAIT_SECONDS" tail -f -n +1 "$2"); then
		pass "$1"
	else
		fail "$1: the stream wrote $(cat "$2")"
	fi
}

echo "# the TV remote"
request "$PROXY" POST /api/tv/sessions "${JSON[@]}" --data-binary '{}'
expect_equal "without a data volume /api/tv/ answers 404" 404 "$STATUS"
request "$LIBRARY" POST /api/tv/sessions "${JSON[@]}" --data-binary '{}'
expect_equal "a TV makes a session on the public API" 201 "$STATUS"
tv_key=$(json_field tvKey)
code=$(json_field code)
expect_equal "the TV's key is 22 base64url characters" 22 "${#tv_key}"
open_stream "/api/tv/$tv_key/events" "$WORK/tv-stream"
stream_carries "the TV's stream opens with a snapshot" "$WORK/tv-stream" "event: snapshot"
request "$LIBRARY" POST /api/library/tv/claim "${JSON[@]}" --data-binary "{\"code\":\"$code\"}"
expect_equal "the phone claims the code on the private API" 200 "$STATUS"
remote_secret=$(json_field remoteSecret)
request "$LIBRARY" POST "/api/library/tv/$remote_secret/show" "${JSON[@]}" \
	--data-binary "{\"slideshowId\":\"$id\"}"
expect_equal "the phone chooses the slideshow" 204 "$STATUS"
stream_carries "the TV's stream carries show at once" "$WORK/tv-stream" "event: show"
request "$LIBRARY" GET "/api/tv/$tv_key/show"
expect_equal "the TV reads the chosen slideshow on its key, never stored" "200 no-store" \
	"$STATUS $(header_value Cache-Control)"
revision=$(sed -n 's/^{"revision":\([0-9]*\),.*/\1/p' "$WORK/body")
request "$LIBRARY" GET "/api/tv/$tv_key/show/$revision/pictures/0?apiKey=client-query" \
	"${CLIENT_CREDENTIALS[@]}"
expect_equal "the TV's picture is Immich's preview, fetched with the server's key only" \
	"200 $(echoed GET "/api/assets/$UUID/thumbnail?size=preview" "$KEY")" "$STATUS $(cat "$WORK/body")"
expect_equal "the TV's picture carries no header but the allowed ones" "$PICTURE_HEADERS" "$(header_names)"

request "$LIBRARY" POST "/api/share/$token/tv" "${JSON[@]}" --data-binary '{}'
expect_equal "a TV on a share link makes a session bound to it" 201 "$STATUS"
bound_key=$(json_field tvKey)
bound_secret=$(json_field remoteSecret)
request "$LIBRARY" POST "/api/tv/remote/$bound_secret/command" "${JSON[@]}" --data-binary '{"type":"play"}'
expect_equal "a command answers 409 tvAway while the TV has no stream open" 409 "$STATUS"
open_stream "/api/tv/$bound_key/events" "$WORK/bound-stream"
stream_carries "the bound TV's stream opens with a snapshot" "$WORK/bound-stream" "event: snapshot"
request "$LIBRARY" POST "/api/tv/remote/$bound_secret/command" "${JSON[@]}" --data-binary '{"type":"pause"}'
expect_equal "the remote's command is accepted" 204 "$STATUS"
stream_carries "the command reaches the TV's stream" "$WORK/bound-stream" '"type":"pause"'
request "$LIBRARY" GET "/api/tv/remote/$bound_secret"
expect_equal "the remote's status answers 204, never stored" "204 no-store" \
	"$STATUS $(header_value Cache-Control)"
head -c 5000 /dev/zero | tr '\0' ' ' >"$WORK/large-body"
request "$LIBRARY" POST /api/tv/sessions "${JSON[@]}" --data-binary "@$WORK/large-body"
expect_equal "a TV request over 4 KiB answers 413" 413 "$STATUS"

# Each case: how the proxy sends X-Forwarded-For (N: a new number each time), and another client's.
# Ten sessions is an origin's limit (SESSIONS.md): another client's session leaves the first one
# standing, the origin's own eleventh replaces it.
make_session() { # case name, curl arguments...: sets made_key
	local name=$1
	shift
	request "$LIBRARY" POST /api/tv/sessions "${JSON[@]}" --data-binary '{}' "$@"
	expect_equal "$name: a session is made" 201 "$STATUS"
	made_key=$(json_field tvKey)
}
expect_session() { # name, expected error, key
	request "$LIBRARY" GET "/api/tv/$3/show"
	expect_equal "$1" "404 $2" "$STATUS $(json_field error)"
}
origin_cases=(
	"a public client, the header appended to|1.0.0.N, 9.9.9.9|1.0.0.1, 9.9.9.8"
	"a client at home, the header appended to|1.0.0.N, 192.168.77.50|1.0.0.1, 192.168.77.51"
	"a client at home, the header replaced|192.168.78.50|192.168.78.51"
	"an IPv6 client with a port|1.0.0.N, [2001:db8::50]:N|1.0.0.1, [2001:db8::51]:1"
	"an IPv4 client with a port|1.0.0.N, 9.9.7.9:N|1.0.0.1, 9.9.7.8:1"
)
for case in "${origin_cases[@]}"; do
	IFS='|' read -r name forwarded other <<<"$case"
	for n in {1..10}; do
		make_session "$name" -H "X-Forwarded-For: ${forwarded//N/$n}"
		[ "$n" != 1 ] || first_key=$made_key
	done
	make_session "$name, another client" -H "X-Forwarded-For: $other"
	expect_session "$name: another client is another origin" notShown "$first_key"
	make_session "$name" -H "X-Forwarded-For: ${forwarded//N/11}"
	expect_session "$name: what the client wrote makes no new origin" noSuchTv "$first_key"
done

# A proxy that adds a header line of its own leaves the client's line in front.
for n in {1..11}; do
	make_session "a header line of the proxy's own" -H "X-Forwarded-For: 1.0.0.$n" \
		-H "X-Forwarded-For: 192.168.79.50"
	[ "$n" != 1 ] || first_key=$made_key
done
expect_session "a header line of the proxy's own: it names the origin" noSuchTv "$first_key"

# Reached over a public network, the header is the client's own and names nobody.
docker network create --subnet "$PUBLIC_SUBNET" "$PUBLIC_NETWORK" >/dev/null
docker network connect "$PUBLIC_NETWORK" "$LIBRARY"
public_address=$(docker inspect --format \
	"{{(index .NetworkSettings.Networks \"$PUBLIC_NETWORK\").IPAddress}}" "$LIBRARY")
for n in {1..11}; do
	made_key=$(curl --silent --max-time "$WAIT_SECONDS" "${JSON[@]}" --data-binary '{}' \
		-H "X-Forwarded-For: 1.0.0.$n" "http://$public_address:8080/api/tv/sessions" |
		sed -n 's/.*"tvKey":"\([A-Za-z0-9_-]*\)".*/\1/p')
	expect_equal "a public peer: session $n is made" 22 "${#made_key}"
	[ "$n" != 1 ] || first_key=$made_key
done
expect_session "a public peer: its own address is the origin" noSuchTv "$first_key"
docker network disconnect "$PUBLIC_NETWORK" "$LIBRARY"

request "$LIBRARY" GET "/r/$bound_secret"
expect_equal "/r/<secret> answers remote.html, revalidated, without a referrer" \
	"200 no-cache no-referrer" \
	"$STATUS $(header_value Cache-Control) $(header_value Referrer-Policy)"
request "$LIBRARY" GET /tv
expect_equal "/tv answers the recipient's page, revalidated, without a referrer" \
	"200 no-cache no-referrer" \
	"$STATUS $(header_value Cache-Control) $(header_value Referrer-Policy)"
tv_probes=(
	"GET /api/tv/$tv_key/state"
	"POST /api/tv/$tv_key/events"
	"GET /api/tv/${tv_key}A/events"
	"GET /API/TV/$tv_key/events"
	"GET /api/tv/$tv_key/show/$revision/pictures/%30"
	"GET /api/tv/%2e%2e/share/$token"
	"DELETE /api/tv/sessions"
	"GET /api/tv/remote/$bound_secret/command"
	"POST /api/tv/remote/$bound_secret"
	"GET /r/${bound_secret}A"
	"POST /r/$bound_secret"
	"GET /tv/extra"
	"POST /tv"
	"GET /internal/tv-picture/$tv_key/0"
)
for case in "${tv_probes[@]}"; do
	read -r method path <<<"$case"
	request "$LIBRARY" "$method" "$path"
	expect_equal "$method $path answers 404" 404 "$STATUS"
done

for secret in "$remote_secret" "$bound_secret"; do
	request "$LIBRARY" POST "/api/tv/remote/$secret/command" "${JSON[@]}" --data-binary '{"type":"disconnect"}'
	expect_equal "disconnect ends the session" 204 "$STATUS"
done
stream_carries "the TV's stream ends with the session" "$WORK/tv-stream" "event: end"
# Caddy logs a stream once it has ended: until that line is there, an absence proves nothing.
wait_for_log "$LIBRARY" '"uri":"/api/tv/…/events"'
docker logs "$LIBRARY" >"$WORK/log-tv" 2>&1
grep -q -F "glissando-library: POST /api/library/tv/…/show 204" "$WORK/log-tv" &&
	pass "the library service logs TV requests with the secret replaced" ||
	fail "the library service logs TV requests with the secret replaced"
grep -q -F -e "$tv_key" -e "$remote_secret" -e "$bound_key" -e "$bound_secret" "$WORK/log-tv" &&
	fail "the container logs a TV key or secret: $(grep -F -e "$tv_key" -e "$remote_secret" \
		-e "$bound_key" -e "$bound_secret" "$WORK/log-tv" | head -n 3)" ||
	pass "the container never logs a TV key or secret"
