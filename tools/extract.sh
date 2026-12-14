#!/usr/bin/env bash
# Extract text from the source documents so the build scripts can read them.
# Requires xpdf/poppler `pdftotext` and Perl. Word (.docx) text is pulled with unzip-free Perl.
# Usage: tools/extract.sh "<source docs root>" "<work dir>"
set -euo pipefail
SRC="$1"; WORK="$2"
mkdir -p "$WORK/utf" "$WORK/table"
cd "$SRC"
# layout text for every PDF, plus table-mode text for plans, assessments and quarterly reports
find . -name "*.pdf" -print0 | xargs -0 -P 8 -I{} sh -c '
  f="$1"; o=$(echo "$f" | sed "s|^\./||; s|/|__|g")
  pdftotext -layout -enc UTF-8 -q "$f" "'"$WORK"'/utf/$o.txt" || true
  case "$f" in *DIA*|*WSDP*|*wsdp*|*elivery*|*Quarterly*) pdftotext -table -enc UTF-8 -q "$f" "'"$WORK"'/table/$o.txt" || true;; esac' _ {}
# Word documents: read word/document.xml with Perl's core IO::Uncompress::Unzip
find . -name "*.docx" -print0 | while IFS= read -r -d '' f; do
  o=$(echo "$f" | sed "s|^\./||; s|/|__|g")
  perl -MIO::Uncompress::Unzip=unzip,\$UnzipError -e '
    my $x; unzip $ARGV[0] => \$x, Name => "word/document.xml" or die $UnzipError;
    $x =~ s{</w:p>}{\n}g; $x =~ s{<w:tab/>}{\t}g; $x =~ s/<[^>]+>//g;
    my %e = (amp=>"&", lt=>"<", gt=>">", quot=>"\"", apos=>"\x27"); $x =~ s/&(\w+);/$e{$1}\/\/"&$1;"/ge;
    print $x;' "$f" > "$WORK/utf/$o.txt" || echo "could not read $f" >&2
done
echo "Text extracted to $WORK"
# Next:
#   perl tools/dia.pl  "$WORK/table" "$WORK/utf" > data/dia.json
#   (list WSDP table files) | perl tools/wsdp.pl "$WORK/table" <files...> > data/wsdp.json
#   perl tools/build.pl "$SRC" "$WORK/utf" .
