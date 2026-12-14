#!/usr/bin/perl
# Parse DIA Assessment Report summary pages (pdftotext -table output) into JSON.
use strict; use warnings; use utf8;
use JSON::PP;
binmode STDOUT, ':utf8';
my ($tabledir, $utfdir) = @ARGV;
opendir(my $dh, $tabledir) or die;
my @files = grep { /DIA Assessment/ } readdir($dh);
my %out;
my $N = qr/(?:\(?-?[\d,]+(?:\.\d+)?%?\)?|-|N\/A)/;
sub lab { my $s = shift; $s =~ s/ /\\s*/g; return $s; }
sub num { my $v = shift; return undef unless defined $v; return undef if $v eq '-' || $v eq 'N/A';
  my $neg = ($v =~ /^\(.*\)$/ || $v =~ /^-/) ? -1 : 1; $v =~ s/[(),%-]//g; return undef if $v eq ''; return $neg * $v; }
for my $f (sort @files) {
  open(my $fh, '<:utf8', "$tabledir/$f") or next; local $/; my $t = <$fh>; close $fh;
  my %r; $r{file} = $f;
  # restrict to summary page if present
  my $p = $t;
  if ($t =~ /(Summary\s*Analysis.*?)(?:\f|$)/s) { $p = $1; ($r{summary_title}) = $p =~ /Summary\s*Analysis\s*[–-]\s*([^\n]*?)\s{3,}/; }
  my %single = (
    population => 'Current population', dw_conn => 'Drinking water connections', ww_conn => 'Wastewater connections',
    sw_conn => 'Stormwater connections');
  for my $k (keys %single) { my $l = lab($single{$k}); if ($p =~ /$l\s+($N)/) { $r{$k} = num($1); } }
  if ($p =~ /High\s*growth\s*council\s+(Yes|No)/i) { $r{high_growth} = $1; }
  if ($p =~ /10\s*year\s*population\s*growth\s+($N)/) { $r{pop_growth_pct} = num($1); }
  my %triple = (assets_pc => 'Total assets per connection \(\$\)', debt_pc => 'Total debt per connection \(\$\)',
    opex_pc => 'Operating costs per connection \(\$\)', charge_pct_income => 'Total charge as % of median',
    price_increase => 'Annual price increase', ffo_debt => 'FFO to debt', netdebt_rev => 'operating revenue\s*%',
    council_netdebt_rev => 'revenue \(approx\)', dc_per_conn => 'connection \(\$\)');
  for my $k (keys %triple) { my $l = lab($triple{$k}); $l =~ s/\\s\*\\s\*/\\s*/g;
    if ($p =~ /$l\s+($N)\s+($N)\s+($N)/) { $r{$k} = [num($1), num($2), num($3)]; } }
  if ($p =~ /Average\s*age\s*outlined\s*in\s*plan\s+($N)\s+($N)\s+($N)/) { $r{network_age} = [num($1), num($2), num($3)]; }
  if ($p =~ /measures\s*achieved\s+($N)/) { $r{los_pct} = num($1); }
  if ($p =~ /Water\s*loss\s*rate\s+($N)/) { $r{water_loss_pct} = num($1); }
  if ($p =~ /per\s*person\s*per\s*day\)\s+($N)/) { $r{consumption_lpd} = num($1); }
  if ($p =~ /Drinking\s*water\s*compliance\s+(Yes|No|Partial\w*)/i) { $r{dw_compliance} = $1; }
  if ($p =~ /Resource\s*consent\s*compliance\s+(Yes|No|Partial\w*)/i) { $r{consent_compliance} = $1; }
  for my $row (['capex_dw','Drinking water'],['capex_ww','Wastewater'],['capex_sw','Stormwater'],['capex_total','Total 10 years']) {
    my $l = lab($row->[1]);
    if ($p =~ /$l\s+($N)\s+($N)\s+($N)\s+($N)/) { $r{$row->[0]} = [num($1),num($2),num($3),num($4)]; } }
  # Narrative from layout text
  (my $u = $f) =~ s/\.txt$//;
  if (open(my $uh, '<:utf8', "$utfdir/$f")) { local $/; my $ut = <$uh>; close $uh; $ut =~ s/\s+/ /g;
    if ($ut =~ /(?:average|projected)[^.]{0,80}?charges?[^.\$]{0,70}?(?:from|start at|starts at|of|begin at) \$([\d,]+)[^.\$]{0,50}?to \$([\d,]+)/i) { $r{charge_y1} = num($1); $r{charge_y10} = num($2); }
    if ($ut =~ /Projected borrowings for water services (?:are|is|of|total|reach|peak)\w*\s*(?:at\s*)?\$([\d.,]+\s*(?:m|b|million|billion))/i) { $r{borrowings_text} = $1; }
    if ($ut =~ /Overall assessment recommendation (.{0,220}?)(?:IN CONFIDENCE|Issues for)/i) { $r{recommendation} = $1; }
    if ($ut =~ /General Comment on Plan (.{0,400}?) Financial Sustainability/i) { $r{general_comment} = $1; }
    if ($ut =~ /Revenue Sufficiency (.{0,600}?) Investment Sufficiency/i) { $r{revenue_comment} = $1; }
    if ($ut =~ /Investment Sufficiency (.{0,600}?) Financing Sufficiency/i) { $r{investment_comment} = $1; }
    if ($ut =~ /Financing Sufficiency (.{0,700}?) Overall assessment/i) { $r{financing_comment} = $1; }
  }
  $out{$f} = \%r;
}
print JSON::PP->new->canonical->pretty->encode(\%out);
