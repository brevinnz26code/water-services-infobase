#!/usr/bin/perl
# Build assets/data.js for the Water Services Provider InfoBase.
# Usage: perl tools/build.pl <source-docs-root> <text-dir> <repo-root>
#   source-docs-root : folder holding IBUs/, Multi Council WSOs/, Single Council WSOs/
#   text-dir         : output of tools/extract.sh (one .txt per document, path separators replaced by "__")
use strict; use warnings; use utf8;
use JSON::PP; use File::Find; use Encode qw(decode);
binmode STDOUT, ':utf8'; binmode STDERR, ':utf8';

my ($SRC, $TXT, $ROOT) = @ARGV;
die "usage: build.pl <src> <txt> <repo>\n" unless $ROOT;
my $json = JSON::PP->new->utf8->canonical;
sub slurp { my $f = shift; open(my $fh, '<:raw', $f) or return undef; local $/; my $d = <$fh>; close $fh; return $d; }
sub slurp_u { my $d = slurp(shift); return undef unless defined $d; $d = decode('UTF-8', $d); $d =~ s/^\x{FEFF}//; return $d; }

my $cfg  = $json->decode(slurp("$ROOT/data/providers.config.json"));
my $dia  = $json->decode(slurp("$ROOT/data/dia.json"));
my $wsdp = $json->decode(slurp("$ROOT/data/wsdp.json"));

# keys written from raw readdir bytes may be double-encoded; repair them
use Encode qw(encode);
for my $h ($dia, $wsdp) { for my $k (keys %$h) { my $f = eval { my $c = $k; my $b = encode('latin1', $c, Encode::FB_CROAK | Encode::LEAVE_SRC); decode('UTF-8', $b, Encode::FB_CROAK | Encode::LEAVE_SRC) };
  if (defined $f && $f ne $k) { $h->{$f} = delete $h->{$k}; } } }
sub sum { my $s = 0; $s += ($_ // 0) for @_; $s }
sub find_key { my ($h, $needle) = @_; my @k = grep { index($_, $needle) >= 0 } sort keys %$h; return $k[0]; }

# ---------------------------------------------------------------- providers
my @providers;
for my $p (@{ $cfg->{providers} }) {
  my %o = %{ $p->{override} // {} };
  my $dk = find_key($dia, $p->{dia});
  my $d = $dk ? $dia->{$dk} : {};
  warn "No DIA record for $p->{id}\n" unless $dk;
  my %m;
  for my $k (qw(population dw_conn ww_conn sw_conn high_growth pop_growth_pct assets_pc debt_pc opex_pc charge_pct_income
                price_increase ffo_debt netdebt_rev council_netdebt_rev network_age los_pct water_loss_pct consumption_lpd
                dw_compliance consent_compliance capex_dw capex_ww capex_sw capex_total charge_y1 charge_y10 borrowings_text dc_per_conn)) {
    $m{$k} = exists $o{$k} ? $o{$k} : $d->{$k};
  }
  $m{population} = undef if defined $m{population} && $m{population} < 100;   # e.g. "1.8m" parsed as 1.8
  my %dia_text = map { $_ => $d->{$_} } grep { defined $d->{$_} } qw(revenue_comment investment_comment financing_comment recommendation);

  # finance from WSDPs
  my %fin;
  if ($o{finance}) { %fin = %{ $o{finance} }; $fin{source} = 'Manual extraction from WSDP tables'; }
  else {
    my (@rev, @exp, $rev, $exp, $cap, @bases, @files);
    for my $needle (@{ $p->{wsdp} // [] }) {
      my $wk = find_key($wsdp, $needle) or do { warn "No WSDP for $p->{id}: $needle\n"; next };
      my $w = $wsdp->{$wk}; push @files, $wk;
      my ($r, $rs, $b);
      if (defined $w->{revenue_10yr}) { ($r, $rs, $b) = ($w->{revenue_10yr}, $w->{revenue}, 'Total revenue (projected statement of comprehensive revenue and expense)'); }
      elsif (defined $w->{op_revenue_10yr}) { ($r, $rs, $b) = ($w->{op_revenue_10yr}, $w->{op_revenue}, 'Total operating revenue'); }
      my ($e, $es);
      if (defined $w->{expenses_10yr}) { ($e, $es) = ($w->{expenses_10yr}, $w->{expenses}); }
      elsif (defined $w->{op_revenue_10yr} && defined $w->{op_surplus_10yr}) {
        $e = $w->{op_revenue_10yr} - $w->{op_surplus_10yr};
        $es = [ map { $w->{op_revenue}[$_] - $w->{op_surplus}[$_] } 0..9 ];
      }
      $rev += $r if defined $r; $exp += $e if defined $e; $cap += $w->{capex_10yr} if defined $w->{capex_10yr};
      push @bases, $b if $b;
      if ($rs) { for my $i (0..9) { $rev[$i] += $rs->[$i] // 0 } }
      if ($es) { for my $i (0..9) { $exp[$i] += $es->[$i] // 0 } }
    }
    if ($o{finance_add}) { $rev += $o{finance_add}{revenue}; $exp += $o{finance_add}{opex}; @rev = (); @exp = (); push @bases, "plus $o{finance_add}{label}"; }
    %fin = (revenue => $rev, opex => $exp, years => 10, basis => join('; ', do { my %s; grep { !$s{$_}++ } @bases }),
            source => 'Automated extraction from WSDP financial tables', wsdp_capex => $cap);
    $fin{revenue_series} = \@rev if @rev == 10 && sum(@rev) > 0;
    $fin{opex_series} = \@exp if @exp == 10 && sum(@exp) > 0;
  }
  $fin{note} = $o{finance_note} if $o{finance_note};

  # capex: DIA summary unless overridden
  my $capex;
  if ($o{capex_total}) { $capex = $o{capex_total}; $m{capex_total} = $capex; $m{capex_source} = 'WSDP funding impact statements (consolidated)'; }
  elsif ($o{capex_from_wsdp} && $fin{wsdp_capex}) { $m{capex_total} = [undef, undef, undef, $fin{wsdp_capex}]; $m{capex_source} = 'WSDP investment sufficiency table'; }
  else { $m{capex_source} = 'DIA assessment summary (from WSDP)'; }

  # derived
  my $basis = $o{connections_basis} // 'dw';
  my $conn = $basis eq 'sw' ? $m{sw_conn} : ($m{dw_conn} // $m{ww_conn});
  $m{connections} = $conn;
  $m{connections_label} = $basis eq 'sw' ? 'stormwater connections' : (defined $m{dw_conn} ? 'drinking water connections' : 'wastewater connections');
  my $yrs = $fin{years} || 10;
  if ($conn) {
    $m{revenue_per_conn} = defined $fin{revenue} ? int($fin{revenue} * 1000 / $yrs / $conn + 0.5) : undef;
    $m{opex_per_conn_total} = defined $fin{opex} ? int($fin{opex} * 1000 / $yrs / $conn + 0.5) : undef;
    $m{capex_per_conn} = ($m{capex_total} && $m{capex_total}[3]) ? int($m{capex_total}[3] * 1000 / $conn + 0.5) : undef;
  }
  delete $fin{wsdp_capex};
  push @providers, { map({ $_ => $p->{$_} } grep { defined $p->{$_} } qw(id name model region councils services note folder)),
                     metrics => \%m, finance => \%fin, dia => \%dia_text, dia_file => $dk };
}

# ---------------------------------------------------------------- documents
my %by_folder = map { $_->{folder} => $_->{id} } @providers;
my %pname_of = map { $_->{id} => $_->{name} } @providers;
my %councils_of = map { $_->{id} => $_->{councils} } @providers;
my %MON = (jan=>1,feb=>2,mar=>3,apr=>4,may=>5,jun=>6,jul=>7,aug=>8,sep=>9,sept=>9,oct=>10,nov=>11,dec=>12);
my $MONRE = qr/(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)/i;
sub ymd { my ($y, $m, $d) = @_; return undef if $y < 2023 || $y > 2027 || $m < 1 || $m > 12; return sprintf('%04d-%02d', $y, $m) . (defined $d && $d >= 1 && $d <= 31 ? sprintf('-%02d', $d) : ''); }
sub mon { my $m = lc shift; $m = substr($m, 0, 4) eq 'sept' ? 'sept' : substr($m, 0, 3); return $MON{$m}; }
sub date_from { my $s = shift;
  return ymd($1, $2, $3) if $s =~ /\b(20\d\d)-(\d\d)-(\d\d)\b/;
  return ymd($1, $2) if $s =~ /\b(20\d\d)-(\d\d)\b/;
  return ymd(2026, 9, 30) if $s =~ /Jul-Sep 2026/;
  return ymd($3, mon($2), $1) if $s =~ /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+$MONRE[\s,-]+(20\d\d)\b/;
  return ymd($2, mon($1)) if $s =~ /\b$MONRE[\s-]+(20\d\d)\b/;
  return ymd($1, $2, $3) if $s =~ /\b(202\d)(\d\d)(\d\d)\b/;
  return ymd($3, $2, $1) if $s =~ /\b(\d\d)(\d\d)(202\d)\b/;
  return ymd($3 < 100 ? 2000 + $3 : $3, $2, $1) if $s =~ /\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/;
  return ymd(2000 + $1, $2, $3) if $s =~ /\b(2[456])(\d\d)(\d\d)\b/;
  return undef; }
sub date_from_text { my $t = shift; return undef unless $t; my $h = substr($t, 0, 2500);
  while ($h =~ /\b(\d{1,2})(?:st|nd|rd|th)?\s+$MONRE\s+(20\d\d)\b/g) { my $d = ymd($3, mon($2), $1); return $d if $d && $d le "2026-12-14"; }
  return undef; }
sub classify { my ($rel, $name) = @_;
  my $n = $name;
  return (q{Media Releases}, q{Media release}) if $rel =~ m{/Media Releases/}i;
  return (q{Board and Governance Meetings}, $n =~ /minutes/i ? q{Minutes} : $n =~ /pack|papers|pd\.pdf/i ? q{Board pack} : q{Agenda}) if $rel =~ m{/Board meetings/}i;
  return ('Foundation Documents', 'Constitution') if $n =~ /constitution/i;
  return ('Foundation Documents', 'Shareholders / partners agreement') if $n =~ /shareholders.?agreement|partners agreement|commitment agreement|heads of agreement/i;
  return ('Foundation Documents', 'Statement of expectations') if $n =~ /statement.of.expectation|SoPE|process for shareholders/i;
  return ('Foundation Documents', 'Transfer / establishment') if $n =~ /transfer.agreement|amalgamation/i;
  return ('Planning and Accountability', 'Water services delivery plan') if $n =~ /WSDP|delivery.plan|deliveryplan/i && $n !~ /media release|covering report|options|infrastructure/i;
  return ('Planning and Accountability', 'DIA assessment report') if $n =~ /DIA Assessment/i;
  return ('Planning and Accountability', 'Quarterly monitoring report') if $n =~ /Quarterly Update/i;
  return ('Media Releases', 'Media release') if $rel =~ m{/Media Releases/}i;
  return ('Board and Governance Meetings', $n =~ /minutes/i ? 'Minutes' : $n =~ /pack|papers|pd\.pdf/i ? 'Board pack' : 'Agenda') if $rel =~ m{/Board meetings/}i;
  return ('Directors and Leadership', 'Board profiles') if $rel =~ m{/Directors/}i;
  return ('Background', 'Background') if $n =~ /^Background|Background and Key Dates/i;
  my $t = $n =~ /strategy/i ? 'Strategy'
        : $n =~ /policy|policies/i ? 'Policy'
        : $n =~ /fees|charges/i ? 'Fees and charges'
        : $n =~ /annual report|six-monthly|statement of intent|audit report/i ? 'Annual and interim reports'
        : $n =~ /disclosure|dashboard/i ? 'Information disclosure and performance'
        : $n =~ /consultation|submission|feedback|have your say|fact sheet|FAQ|Q and A/i ? 'Consultation and engagement'
        : $n =~ /agenda|minutes|report -|council/i ? 'Council decisions'
        : $n =~ /asset management|infrastructure|risk/i ? 'Asset and risk management'
        : 'Advice and analysis';
  return ('Planning and Accountability', $t); }
sub nice_title { my ($name, $type) = @_;
  (my $t = $name) =~ s/\.(pdf|docx)$//i;
  $t =~ s/\.docx\s.*$//i;
  $t =~ s/^(QLDC )?Media Release \d{4}-\d\d(?:-\d\d)? - //i;
  $t =~ s/^Media Release - //i;
  $t =~ s/^(Background|Board Profiles) - //i;
  if ($t !~ / / || $t =~ /^[\w-]+$/) { $t =~ s/[-_]+/ /g; }
  $t =~ s/\s+/ /g; $t =~ s/^\s+|\s+$//g;
  return ucfirst $t; }
sub clean_text { my $t = shift // ''; $t =~ s/\r//g; $t =~ s/\f/\n/g;
  my @l = map { s/[ \t]{2,}/ /gr =~ s/^\s+|\s+$//gr } split /\n/, $t;
  my $o = join "\n", @l; $o =~ s/\n{3,}/\n\n/g; return $o; }

my @docs; my %seen_title;
find({ no_chdir => 1, wanted => sub {
  return unless -f $_ && /\.(pdf|docx)$/i;
  my $full = $_; (my $rel = $full) =~ s/^\Q$SRC\E[\/\\]?//; $rel =~ s{\\}{/}g;
  my $relu = decode('UTF-8', $rel);
  my ($folder) = $relu =~ m{^([^/]+/[^/]+)/};
  my $pid = $by_folder{$folder} or do { warn "No provider for $relu\n"; return };
  my ($name) = $relu =~ m{([^/]+)$};
  my ($cat, $type) = classify($relu, $name);
  (my $tf = $rel) =~ s{/}{__}g; my $text = slurp_u("$TXT/$tf.txt");
  if (!defined $text && $name =~ /torohanga/) { $text = undef; }
  my $bad = defined $text && $text =~ /^\s*<!DOCTYPE html/i;
  my $ct = clean_text($text);
  my ($src_url) = $ct =~ /Source:\s*(https?:\/\/\S+)/;
  my $body = $ct; $body =~ s/^.*?Source:[^\n]*\n//s if $src_url;
  $body =~ s/^\s*(Media Release|Background page[^\n]*)\n//gi;
  $body =~ s/^\s*(Sensitivity: General|\[UNCLASSIFIED\]|IN CONFIDENCE)\s*$//gmi;
  (my $flat = $body) =~ s/\s+/ /g; $flat =~ s/^\s+//;
  my $excerpt = substr($flat, 0, 320); $excerpt =~ s/\s\S*$/…/ if length($flat) > 320;
  my $date = date_from($name) // date_from_text($ct);
  my %doc = (id => sprintf('d%03d', scalar(@docs) + 1), provider => $pid, title => nice_title($name, $type), file => $name,
             path => $relu, category => $cat, type => $type, ext => lc(($name =~ /\.(\w+)$/)[0]), size => -s $full);
  if ($cat eq q{Background} && $date) { $doc{captured} = $date; undef $date; }
  $doc{date} = $date if $date;
  $doc{url} = $src_url if $src_url;
  if ($bad || !$text || length($flat) < 40) { $doc{excerpt} = $bad ? 'The file in the source folder is a saved web page error, not the document itself.' : 'No extractable text (scanned or image-based document).'; $doc{flag} = 'notext'; }
  else { $doc{excerpt} = $excerpt; }
  my $pname = $pname_of{$pid};
  if ($type eq q{Water services delivery plan} && !$doc{flag}) { (my $who = $name) =~ s/^.*?WSDP - //; $who =~ s/\.(pdf|docx)$//i; if ($name !~ /^WSDP - /) { $who = $pname; for my $c (@{ $councils_of{$pid} }) { (my $base = $c) =~ s/ (District|City|Regional) Council$//; $base =~ s/[^\x00-\x7f]/./g; if ($name =~ /$base/i) { $who = $c; last } } } $doc{excerpt} = "Water Services Delivery Plan for $who, prepared under the Local Government (Water Services Preliminary Arrangements) Act 2024. Sets out the proposed delivery model, 10-year financial projections, investment and implementation plan."; }
  elsif ($type eq q{DIA assessment report}) { my ($rec) = $flat =~ /(The overall recommendation[^.]*\.)/; $doc{excerpt} = "Department of Internal Affairs assessment of the Water Services Delivery Plan against the statutory requirements, covering financial sustainability, revenue, investment and financing sufficiency." . ($rec ? " $rec" : ""); }
  elsif ($type eq q{Quarterly monitoring report}) { $doc{excerpt} = "Quarterly report to the Department of Internal Affairs on implementing the accepted plan, 1 July to 30 September 2026: progress on milestones, issues and risks, and expected activity next quarter."; }
  if ($cat =~ /Media|Background|Directors/ && !$bad && $text) { my $b = $body; $b = substr($b, 0, 7000) . "\n\n[…]" if length($b) > 7000; $doc{body} = $b; }
  push @docs, \%doc;
}}, $SRC);
@docs = sort { $a->{provider} cmp $b->{provider} || ($b->{date} // '') cmp ($a->{date} // '') || $a->{title} cmp $b->{title} } @docs;
my $i = 0; $_->{id} = sprintf('d%03d', ++$i) for @docs;

my $out = { generated => scalar(localtime), providers => \@providers, documents => \@docs };
my $js = JSON::PP->new->utf8->canonical->encode($out);
open(my $fh, '>:raw', "$ROOT/assets/data.js") or die $!;
print $fh "window.INFOBASE = $js;\n"; close $fh;
printf STDERR "providers=%d documents=%d bytes=%d\n", scalar(@providers), scalar(@docs), length($js);
