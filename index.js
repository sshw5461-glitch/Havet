const { Client, GatewayIntentBits, Collection, REST, Routes, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
require('./keepalive');

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

client.commands = new Collection();

const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));

for (const file of commandFiles) {
  const command = require(path.join(commandsPath, file));
  if (command.data && command.execute) {
    client.commands.set(command.data.name, command);
  }
}

client.once('ready', async () => {
  console.log(`✅ البوت شغال: ${client.user.tag}`);

  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const commands = [...client.commands.values()].map(c => c.data.toJSON());

  try {
    if (process.env.GUILD_ID) {
      await rest.put(
        Routes.applicationGuildCommands(client.user.id, process.env.GUILD_ID),
        { body: commands }
      );
      console.log(`✅ تم تسجيل ${commands.length} أمر في السيرفر`);
    } else {
      await rest.put(
        Routes.applicationCommands(client.user.id),
        { body: commands }
      );
      console.log(`✅ تم تسجيل ${commands.length} أمر بشكل عام (قد يأخذ حتى ساعة للظهور)`);
    }
  } catch (err) {
    console.error('❌ خطأ في تسجيل الأوامر:', err);
  }

  client.user.setActivity('🚔 المرور | /مساعدة', { type: 3 });
});

client.on('interactionCreate', async interaction => {
  // Autocomplete
  if (interaction.isAutocomplete()) {
    const command = client.commands.get(interaction.commandName);
    if (command?.autocomplete) {
      try { await command.autocomplete(interaction); } catch (_) {}
    }
    return;
  }

  // Button interactions
  if (interaction.isButton()) {
    if (interaction.customId === 'confirm_salaries') {
      await interaction.deferUpdate();
      const paySalariesCmd = client.commands.get('صرف-رواتب');
      const result = await paySalariesCmd.distributeSalaries(interaction, interaction.guild);

      if (result.error) {
        await interaction.editReply({ content: `❌ ${result.error}`, embeds: [], components: [] });
        return;
      }

      const doneEmbed = new EmbedBuilder()
        .setColor(0x2ECC71)
        .setTitle('✅ تم صرف الرواتب بنجاح')
        .setDescription(result.summary.join('\n'))
        .addFields(
          { name: '👥 إجمالي الأعضاء', value: `${result.totalCount}`, inline: true },
          { name: '💸 إجمالي المصروف', value: `${result.totalPaid.toLocaleString()} ريال`, inline: true },
        )
        .setFooter({ text: `صرفها: ${interaction.user.username}` })
        .setTimestamp();

      await interaction.editReply({ embeds: [doneEmbed], components: [] });
      return;
    }

    if (interaction.customId === 'cancel_salaries') {
      await interaction.update({
        embeds: [new EmbedBuilder()
          .setColor(0x95A5A6)
          .setTitle('❌ تم إلغاء صرف الرواتب')
          .setTimestamp()],
        components: []
      });
      return;
    }
  }

  // Slash commands
  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(`❌ خطأ في الأمر ${interaction.commandName}:`, err);
    const msg = { content: '❌ حدث خطأ أثناء تنفيذ الأمر. حاول مجدداً.' };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(msg).catch(() => {});
    } else {
      await interaction.reply(msg).catch(() => {});
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
