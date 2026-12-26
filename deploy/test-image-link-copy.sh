# Sourced by deploy/test-image-library.sh with its harness and that of test-image-tv.sh, while the
# library container runs, the fake Immich is stopped and an ordinary slideshow is shared by $token:
# a link copy's pictures come from the data volume through Caddy (ADR-0070), for a share link and
# for a TV.

# What a stored picture's answer carries: PICTURE_HEADERS, the same as Immich's preview.
readonly STORED_PICTURE_ANSWER="200 image/jpeg private, max-age=86400"

link_copy_document() { # sha256...
	local pictures="" hash
	for hash in "$@"; do
		pictures+="${pictures:+,}{\"capturedAt\":\"2025-09-30T10:00:00Z\",\"width\":1920,\"height\":1080,\"fileName\":\"a.jpg\",\"storedPicture\":{\"sha256\":\"$hash\"},\"colours\":{\"veil\":\"#2A2340\",\"accent\":\"#F3B7A6\"}}"
	done
	printf '{"format":"glissando-server","formatVersion":%s,"slideshow":{"title":"Link copy","createdAt":"2025-10-01T08:00:00Z","secondsPerPicture":5,"songs":[],"pictures":[%s]}}' \
		"$SERVER_DOCUMENT_FORMAT_VERSION" "$pictures"
}

make_link_copy() { # picture file: sets COPY_ID and COPY_HASH
	COPY_HASH=$(sha256sum "$1" | cut -d ' ' -f 1)
	request "$LIBRARY" POST "/api/library/slideshows?kind=linkCopy" "${JSON[@]}" --data-binary "$(link_copy_document)"
	COPY_ID=$(json_field id)
	request "$LIBRARY" PUT "/api/library/slideshows/$COPY_ID/pictures/$COPY_HASH" \
		-H "Content-Type: image/jpeg" --data-binary "@$1"
	request "$LIBRARY" PUT "/api/library/slideshows/$COPY_ID" -H 'If-Match: "1"' "${JSON[@]}" \
		--data-binary "$(link_copy_document "$COPY_HASH")"
	expect_equal "a link copy with a stored picture is saved" 200 "$STATUS"
}

expect_stored_picture() { # name, file
	expect_equal "$1 answers a JPEG kept a day" "$STORED_PICTURE_ANSWER" \
		"$STATUS $(header_value Content-Type) $(header_value Cache-Control)"
	cmp -s "$2" "$WORK/body" && pass "$1 is the stored file" || fail "$1 is the stored file"
	expect_equal "$1 carries no header but the allowed ones" "$PICTURE_HEADERS" "$(header_names)"
}

echo "# a link copy's pictures, with Immich down"
printf '\377\330\377\340shared' >"$WORK/shared.jpg"
printf '\377\330\377\340other' >"$WORK/other.jpg"
make_link_copy "$WORK/other.jpg"
other_file="$COPY_ID/$COPY_HASH"
make_link_copy "$WORK/shared.jpg"
request "$LIBRARY" POST "/api/library/slideshows/$COPY_ID/share" "${JSON[@]}" --data-binary '{}'
expect_equal "sharing a link copy answers 201" 201 "$STATUS"
copy_token=$(json_field token)
request "$LIBRARY" GET /api/library/link-copies
expect_equal "the link copies are listed under /api/library/, never stored" "200 no-store" \
	"$STATUS $(header_value Cache-Control)"
grep -q -F "$copy_token" "$WORK/body" && pass "the list of link copies holds the copy's link" ||
	fail "the list of link copies holds the copy's link: $(cat "$WORK/body")"
list_probes=(
	/api/share/link-copies
	"/api/share/$copy_token/link-copies"
	/api/share/library/link-copies
	/api/share/../library/link-copies
	/api/share/%2e%2e/library/link-copies
	/s/link-copies
	"/s/$copy_token/link-copies"
	/s/../api/library/link-copies
	/internal/link-copies
)
for path in "${list_probes[@]}"; do
	request "$LIBRARY" GET "$path"
	expect_equal "GET $path answers 404, not the list of link copies" 404 "$STATUS"
done
copy_picture="/api/share/$copy_token/2/pictures/0"
request "$LIBRARY" GET "$copy_picture"
expect_stored_picture "a link copy's picture" "$WORK/shared.jpg"
copy_etag=$(header_value ETag)
request "$LIBRARY" GET "$copy_picture" -H "If-None-Match: $copy_etag"
expect_equal "a kept picture is not sent again" 304 "$STATUS"
request "$LIBRARY" GET "$copy_picture" --head
expect_equal "HEAD answers the picture's headers" "$STORED_PICTURE_ANSWER" \
	"$STATUS $(header_value Content-Type) $(header_value Cache-Control)"
request "$LIBRARY" GET "$copy_picture" -H "X-Glissando-Stored-Picture: $other_file" \
	-H "X-Glissando-Immich-Asset: $UUID"
expect_stored_picture "a link copy's picture, asked with a crafted file name," "$WORK/shared.jpg"
request "$LIBRARY" GET "/api/share/$token/2/pictures/0" -H "X-Glissando-Stored-Picture: $other_file"
expect_equal "a crafted file name leaves an ordinary slideshow's picture with Immich" 502 "$STATUS"
request "$LIBRARY" GET "/api/share/$copy_token/2/pictures/1"
expect_equal "a picture the link copy does not have answers 404 noSuchPicture, not kept" \
	"404 noSuchPicture " "$STATUS $(json_field error) $(header_value Cache-Control)"
copy_probes=(
	"/api/share/$copy_token/2/pictures/$COPY_HASH"
	"/api/share/$copy_token/2/pictures/../$other_file"
	"/api/share/$copy_token/2/pictures/..%2f..%2f$COPY_ID%2f$COPY_HASH"
	"/pictures/$COPY_ID/$COPY_HASH"
)
for path in "${copy_probes[@]}"; do
	request "$LIBRARY" GET "$path"
	expect_equal "GET $path answers 404" 404 "$STATUS"
done

request "$LIBRARY" POST /api/tv/sessions "${JSON[@]}" --data-binary '{}'
copy_tv_key=$(json_field tvKey)
request "$LIBRARY" POST /api/library/tv/claim "${JSON[@]}" --data-binary "{\"code\":\"$(json_field code)\"}"
request "$LIBRARY" POST "/api/library/tv/$(json_field remoteSecret)/show" "${JSON[@]}" \
	--data-binary "{\"slideshowId\":\"$COPY_ID\"}"
expect_equal "the phone chooses the link copy" 204 "$STATUS"
request "$LIBRARY" GET "/api/tv/$copy_tv_key/show/2/pictures/0"
expect_stored_picture "the TV's picture of a link copy" "$WORK/shared.jpg"

docker exec "$LIBRARY" rm "/data/pictures/$COPY_ID/$COPY_HASH"
request "$LIBRARY" GET "$copy_picture"
expect_equal "a picture whose file is gone answers 404 noSuchPicture" "404 noSuchPicture" \
	"$STATUS $(json_field error)"
request "$LIBRARY" DELETE "/api/library/slideshows/$COPY_ID/share"
request "$LIBRARY" GET "$copy_picture"
expect_equal "a link copy's picture answers 404 once the link is off" "404 notShared" \
	"$STATUS $(json_field error)"
docker logs "$LIBRARY" >"$WORK/log-link-copy" 2>&1
grep -q -F "$copy_token" "$WORK/log-link-copy" && fail "the container logs a link copy's token" ||
	pass "the container never logs a link copy's token"
