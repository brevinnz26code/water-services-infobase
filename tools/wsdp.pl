#!/usr/bin/perl
# Extract 10-year revenue / expenses / capex from WSDP (pdftotext -table output). Values in $000.
use strict; use warnings; use utf8; use JSON::PP;
binmode STDOUT, ':utf8';
my $dir = shift;
my @files = @ARGV;
my $NUM = qr/\(?-?[\d]{1,3}(?:,\d{3})*(?:\.\d+)?\)?|-/;
sub nums { my $s = shift; my @n;
  while ($s =~ /(?<![\w.])($NUM)(?![\w%])/g) { my $v = $1; next if $v eq '-' && 0; my $neg = $v =~ /^\(|^-\d/ ? -1 : 1; (my $c = $v) =~ s/[(),-]//g; push @n, $c eq '' ? 0 : $neg*$c; }
  return @n; }
sub rows { my ($t, $re) = @_; my @r;
  for my $line (split /\n/, $t) { if ($line =~ /^\s*$re\b(.*)$/i) { my $rest = $+; my @n = nums($rest); push @r, [@n[0..9]] if @n >= 10 && @n <= 12; } }
  return @r; }
sub sum { my $s = 0; $s += ($_ // 0) for @_; $s }
sub pick { my @r = @_; return undef unless @r;
  # dedupe identical rows
  my %seen; @r = grep { !$seen{join ',', @$_}++ } @r;
  return $r[0] if @r == 1;
  # find a row equal to the sum of 3 (or 2) others on year-1 and year-10
  for my $i (0..$#r) { my @o = grep { $_ != $i } 0..$#r;
    for my $k (2,3) { next if @o < $k;
      my @combos = combos(\@o, $k);
      for my $c (@combos) { my ($ok) = 1;
        for my $y (0, 9) { my $s = sum(map { $r[$_][$y] } @$c); $ok = 0 if abs($s - $r[$i][$y]) > 3 + 0.002*abs($s); }
        return $r[$i] if $ok; } } }
  # else sum of the first three if they look like DW/WW/SW, otherwise largest
  my @sorted = sort { sum(@$b) <=> sum(@$a) } @r; return $sorted[0]; }
sub combos { my ($a, $k) = @_; return ([]) if $k == 0; my @out;
  for my $i (0..$#$a) { for my $c (combos([@$a[$i+1..$#$a]], $k-1)) { push @out, [$a->[$i], @$c]; } } return @out; }
my %out;
for my $f (@files) {
  open(my $fh, '<:utf8', "$dir/$f") or do { warn "cannot open $f"; next }; local $/; my $t = <$fh>; close $fh;
  my %r = (file => $f);
  my $rev = pick(rows($t, qr/Total (?:operating )?revenue(?:s)?(?: and income)?/));
  my $exp = pick(rows($t, qr/Total (?:operating )?(?:expenses|expenditure)/));
  my $opr = pick(rows($t, qr/Total operating revenue/));
  my $sur = pick(rows($t, qr/Operating\s*surplus\s*\/?\s*\(deficit\)\s*excluding\s*capital\s*revenues?/));
  $r{op_surplus} = $sur if $sur;
  my $cap = pick(rows($t, qr/Total capital expenditure(?: [–-] all water services? assets| \(all water services\))?/));
  $r{revenue} = $rev if $rev; $r{expenses} = $exp if $exp; $r{op_revenue} = $opr if $opr; $r{capex} = $cap if $cap;
  for my $k (qw(revenue expenses op_revenue capex op_surplus)) { $r{"${k}_10yr"} = sum(@{$r{$k}}) if $r{$k}; }
  $out{$f} = \%r;
}
print JSON::PP->new->canonical->pretty->encode(\%out);
